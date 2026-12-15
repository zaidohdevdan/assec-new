import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import * as crypto from 'crypto';

export const TWO_FACTOR_ALLOWED_ROLES: readonly Role[] = [
  Role.ADMIN,
  Role.PRESIDENT,
  Role.CONTABILIDADE,
  Role.EDITOR,
];

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOTP_STEP_SECONDS = 30;
const REPLAY_TTL_MS = 90_000;
const MAX_REPLAY_ENTRIES = 10_000;

@Injectable()
export class TwoFactorService {
  private readonly usedSteps = new Map<string, number>();
  private ephemeralKey: Buffer | null = null;

  constructor(@Optional() private readonly configService?: ConfigService) {}

  private getKey(): Buffer {
    const explicitKey =
      this.configService?.get<string>('TWO_FACTOR_ENCRYPTION_KEY') ||
      process.env.TWO_FACTOR_ENCRYPTION_KEY;
    const jwtSecret =
      this.configService?.get<string>('JWT_SECRET') || process.env.JWT_SECRET;

    const rawSecret = explicitKey?.trim() || jwtSecret?.trim();
    if (rawSecret) {
      return Buffer.from(
        crypto.hkdfSync(
          'sha256',
          Buffer.from(rawSecret, 'utf8'),
          Buffer.from('assec-2fa-salt-v1', 'utf8'),
          Buffer.from('two-factor-secret-encryption', 'utf8'),
          32,
        ),
      );
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'TWO_FACTOR_ENCRYPTION_KEY or JWT_SECRET must be set in production.',
      );
    }

    if (!this.ephemeralKey) {
      console.warn(
        '[TwoFactorService] Using ephemeral key for non-production environment.',
      );
      this.ephemeralKey = crypto.randomBytes(32);
    }
    return this.ephemeralKey;
  }

  base32Encode(buffer: Buffer): string {
    let bits = 0;
    let value = 0;
    let output = '';

    for (const byte of buffer) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }

    if (bits > 0) {
      output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }

    return output;
  }

  base32Decode(input: string): Buffer {
    const cleaned = input.toUpperCase().replace(/[\s=-]/g, '');
    if (!cleaned || !/^[A-Z2-7]+$/.test(cleaned)) {
      throw new Error('Invalid Base32 secret');
    }

    let bits = 0;
    let value = 0;
    const bytes: number[] = [];

    for (const char of cleaned) {
      const idx = BASE32_ALPHABET.indexOf(char);
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        bytes.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }

    return Buffer.from(bytes);
  }

  generateSecret(): string {
    return this.base32Encode(crypto.randomBytes(20));
  }

  buildOtpAuthUri(email: string, base32Secret: string): string {
    const label = encodeURIComponent(`ASSEC:${email}`);
    const issuer = encodeURIComponent('ASSEC');
    return `otpauth://totp/${label}?secret=${base32Secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=${TOTP_STEP_SECONDS}`;
  }

  encryptSecret(plainBase32: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.getKey(), iv);
    const ciphertext = Buffer.concat([
      cipher.update(plainBase32, 'utf8'),
      cipher.final(),
    ]);
    const tag = cipher.getAuthTag();
    return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${ciphertext.toString('hex')}`;
  }

  decryptSecret(payload: string): string {
    try {
      const parts = payload.split(':');
      if (parts.length !== 4 || parts[0] !== 'v1') {
        throw new Error('Malformed encrypted secret');
      }
      const iv = Buffer.from(parts[1], 'hex');
      const tag = Buffer.from(parts[2], 'hex');
      const ciphertext = Buffer.from(parts[3], 'hex');

      if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
        throw new Error('Invalid encrypted secret dimensions');
      }

      const decipher = crypto.createDecipheriv(
        'aes-256-gcm',
        this.getKey(),
        iv,
      );
      decipher.setAuthTag(tag);
      return Buffer.concat([
        decipher.update(ciphertext),
        decipher.final(),
      ]).toString('utf8');
    } catch {
      throw new UnauthorizedException(
        'Configuração de 2FA inválida ou corrompida.',
      );
    }
  }

  generateTotp(base32Secret: string, step: number): string {
    const key = this.base32Decode(base32Secret);
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(step), 0);

    const hmac = crypto.createHmac('sha1', key).update(counter).digest();
    const offset = hmac[hmac.length - 1] & 0x0f;
    const binCode =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);

    return (binCode % 1_000_000).toString().padStart(6, '0');
  }

  verifyTotp(
    base32Secret: string,
    rawCode: string,
    userId?: string,
    nowMs = Date.now(),
  ): boolean {
    const code = rawCode.trim();
    if (!/^\d{6}$/.test(code)) {
      return false;
    }

    const currentStep = Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);
    const providedBuf = Buffer.from(code, 'utf8');
    let matchedStep: number | null = null;

    for (const drift of [0, -1, 1]) {
      const candidateStep = currentStep + drift;
      if (candidateStep < 0) continue;
      const expected = this.generateTotp(base32Secret, candidateStep);
      const expectedBuf = Buffer.from(expected, 'utf8');
      if (
        expectedBuf.length === providedBuf.length &&
        crypto.timingSafeEqual(providedBuf, expectedBuf)
      ) {
        matchedStep = candidateStep;
        break;
      }
    }

    if (matchedStep === null) {
      return false;
    }

    if (userId) {
      this.pruneReplayCache(nowMs);
      const replayKey = `${userId}:${matchedStep}`;
      const blockedUntil = this.usedSteps.get(replayKey);
      if (blockedUntil && blockedUntil > nowMs) {
        return false;
      }
      this.usedSteps.set(replayKey, nowMs + REPLAY_TTL_MS);
    }

    return true;
  }

  generateRecoveryCodes(count = 8): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      let raw = '';
      for (let j = 0; j < 8; j++) {
        raw += RECOVERY_ALPHABET[crypto.randomInt(0, RECOVERY_ALPHABET.length)];
      }
      codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
    }
    return codes;
  }

  normalizeRecoveryCode(code: string): string {
    return code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  }

  hashRecoveryCode(userId: string, code: string): string {
    const normalized = this.normalizeRecoveryCode(code);
    return crypto
      .createHmac('sha256', this.getKey())
      .update(`${userId}:${normalized}`)
      .digest('hex');
  }

  matchRecoveryCode(
    userId: string,
    rawCode: string,
    storedHashes: string[],
  ): { matched: boolean; remainingHashes: string[] } {
    const normalized = this.normalizeRecoveryCode(rawCode);
    if (normalized.length < 8 || storedHashes.length === 0) {
      return { matched: false, remainingHashes: storedHashes };
    }

    const candidateBuf = Buffer.from(
      this.hashRecoveryCode(userId, normalized),
      'hex',
    );
    let matchedIndex = -1;

    for (let i = 0; i < storedHashes.length; i++) {
      const storedBuf = Buffer.from(storedHashes[i], 'hex');
      if (
        storedBuf.length === candidateBuf.length &&
        crypto.timingSafeEqual(candidateBuf, storedBuf) &&
        matchedIndex === -1
      ) {
        matchedIndex = i;
      }
    }

    if (matchedIndex === -1) {
      return { matched: false, remainingHashes: storedHashes };
    }

    return {
      matched: true,
      remainingHashes: storedHashes.filter((_, idx) => idx !== matchedIndex),
    };
  }

  resetReplayCache(): void {
    this.usedSteps.clear();
  }

  private pruneReplayCache(nowMs: number): void {
    if (this.usedSteps.size < MAX_REPLAY_ENTRIES) return;
    for (const [k, exp] of this.usedSteps) {
      if (exp <= nowMs) {
        this.usedSteps.delete(k);
      }
    }
  }
}
