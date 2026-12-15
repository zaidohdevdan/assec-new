import { UnauthorizedException } from '@nestjs/common';
import { TwoFactorService } from './two-factor.service';

describe('TwoFactorService (AES-256-GCM, TOTP RFC 6238, Anti-Replay & Recovery)', () => {
  let service: TwoFactorService;

  beforeEach(() => {
    process.env.TWO_FACTOR_ENCRYPTION_KEY =
      'test-2fa-master-key-for-unit-tests-only-32bytes';
    service = new TwoFactorService();
  });

  afterEach(() => {
    delete process.env.TWO_FACTOR_ENCRYPTION_KEY;
  });

  it('encrypts and decrypts Base32 secrets with AES-256-GCM and rejects tampered ciphertext/tag', () => {
    const secret = service.generateSecret();
    const enc1 = service.encryptSecret(secret);
    const enc2 = service.encryptSecret(secret);

    expect(enc1).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/);
    expect(enc1).not.toBe(enc2); // fresh random IV per encryption
    expect(service.decryptSecret(enc1)).toBe(secret);

    // Flip last hex character in auth tag
    const parts = enc1.split(':');
    const lastChar = parts[2].slice(-1);
    parts[2] = parts[2].slice(0, -1) + (lastChar === '0' ? '1' : '0');

    expect(() => service.decryptSecret(parts.join(':'))).toThrow(
      UnauthorizedException,
    );
  });

  it('verifies TOTP within +-1 step window and blocks same-step replay attacks', () => {
    const secret = service.generateSecret();
    const nowMs = 1_700_000_010_000;
    const step = Math.floor(nowMs / 1000 / 30);

    const prevCode = service.generateTotp(secret, step - 1);
    const currentCode = service.generateTotp(secret, step);
    const farPastCode = service.generateTotp(secret, step - 3);

    expect(service.verifyTotp(secret, farPastCode, 'admin-1', nowMs)).toBe(
      false,
    );
    expect(service.verifyTotp(secret, prevCode, 'admin-1', nowMs)).toBe(true);
    // Replaying exact same step for same user within TTL must be rejected
    expect(service.verifyTotp(secret, prevCode, 'admin-1', nowMs + 1000)).toBe(
      false,
    );
    // Current step still accepted once
    expect(
      service.verifyTotp(secret, currentCode, 'admin-1', nowMs + 1000),
    ).toBe(true);
  });

  it('generates 8 single-use recovery codes and matches via constant-time HMAC', () => {
    const codes = service.generateRecoveryCodes(8);
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);

    const hashes = codes.map((c) => service.hashRecoveryCode('admin-1', c));
    const target = codes[3];

    // Accepts case-insensitive without dash
    const hit = service.matchRecoveryCode(
      'admin-1',
      target.replace('-', '').toLowerCase(),
      hashes,
    );
    expect(hit.matched).toBe(true);
    expect(hit.remainingHashes).toHaveLength(7);

    // Cannot reuse the consumed code
    const reuse = service.matchRecoveryCode(
      'admin-1',
      target,
      hit.remainingHashes,
    );
    expect(reuse.matched).toBe(false);

    // Cross-user recovery hash does not match
    const crossUser = service.matchRecoveryCode('admin-2', codes[0], hashes);
    expect(crossUser.matched).toBe(false);
  });
});
