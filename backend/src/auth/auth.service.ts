import {
  BadRequestException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import { TwoFactorService } from './two-factor.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { User } from '@prisma/client';
import {
  isAcceptablePassword,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
} from './password-policy';

interface PasswordResetTokenPayload {
  purpose?: string;
  sub?: string;
  tv?: number;
  ph?: string;
}

interface TwoFactorChallengePayload {
  purpose?: string;
  sub?: string;
  tv?: number;
}

interface TwoFactorSetupPayload {
  purpose?: string;
  sub?: string;
  encSecret?: string;
}

// Hash used to burn the same CPU time when the e-mail does not exist, so the
// response time does not reveal which accounts are registered.
// Computed once at module load (cost factor matches UsersService).
const TIMING_EQUALIZER_HASH = bcrypt.hashSync(
  'timing-equalizer-not-a-password',
  10,
);

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    @Optional() private configService?: ConfigService,
    @Optional() private mailService?: MailService,
    @Optional() private twoFactorService?: TwoFactorService,
  ) {}

  private passwordFingerprint(passwordHash: string): string {
    return crypto
      .createHash('sha256')
      .update(passwordHash)
      .digest('hex')
      .slice(0, 16);
  }

  /**
   * Validates credentials in (approximately) constant time and returns the
   * public user, or null for ANY failure (unknown e-mail, wrong password or
   * suspended account). Callers must not distinguish these cases to the client.
   */
  async validateUser(
    email: string,
    pass: string,
  ): Promise<Omit<
    User,
    'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'
  > | null> {
    const user = await this.usersService.findByEmail(email);

    // Always run bcrypt, even when the user does not exist.
    const passwordMatch = await bcrypt.compare(
      pass,
      user?.password ?? TIMING_EQUALIZER_HASH,
    );

    if (!user || !passwordMatch) return null;

    // Suspended/inactive accounts cannot log in. Same outcome as a wrong
    // password so the response never confirms that the password was correct.
    if (user.status !== 'Ativo') return null;

    const result: Partial<User> = { ...user };
    delete result.password;
    delete result.twoFactorSecret;
    delete result.twoFactorRecoveryCodes;
    return result as Omit<
      User,
      'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'
    >;
  }

  login<
    TUser extends Omit<
      User,
      'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'
    >,
  >(user: TUser) {
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      purpose: 'session',
      tokenVersion: (user as { tokenVersion?: number }).tokenVersion ?? 0,
    };
    return {
      access_token: this.jwtService.sign(payload),
      user,
    };
  }

  async requestPasswordReset(
    email: string,
  ): Promise<{ sent: boolean; userId?: string }> {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.usersService.findByEmail(normalizedEmail);

    if (!user || user.status !== 'Ativo') {
      return { sent: false };
    }

    const resetToken = this.jwtService.sign(
      {
        purpose: 'password-reset',
        sub: user.id,
        tv: user.tokenVersion ?? 0,
        ph: this.passwordFingerprint(user.password),
      },
      { expiresIn: '30m', algorithm: 'HS256' },
    );

    const configuredUrl = this.configService
      ?.get<string>('FRONTEND_URL')
      ?.trim();
    const fallbackUrl =
      process.env.NODE_ENV === 'production'
        ? 'https://assecce.com.br'
        : 'http://localhost:3000';
    const baseUrl = (configuredUrl || fallbackUrl).replace(/\/$/, '');
    const resetUrl = `${baseUrl}/redefinir-senha?token=${encodeURIComponent(
      resetToken,
    )}`;

    await this.mailService?.sendPasswordResetEmail({
      name: user.displayName || user.name,
      email: user.email,
      resetUrl,
      expiresInMinutes: 30,
    });

    return { sent: true, userId: user.id };
  }

  async confirmPasswordReset(
    token: string,
    newPassword: string,
  ): Promise<{ userId: string; email: string }> {
    if (!isAcceptablePassword(newPassword)) {
      throw new BadRequestException(
        `A nova senha deve ter entre ${MIN_PASSWORD_LENGTH} e ${MAX_PASSWORD_LENGTH} caracteres.`,
      );
    }

    let payload: PasswordResetTokenPayload;
    try {
      payload = this.jwtService.verify<PasswordResetTokenPayload>(token, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException(
        'Link de redefinição inválido ou expirado. Solicite um novo link.',
      );
    }

    if (
      payload?.purpose !== 'password-reset' ||
      typeof payload.sub !== 'string' ||
      typeof payload.tv !== 'number' ||
      typeof payload.ph !== 'string'
    ) {
      throw new UnauthorizedException(
        'Link de redefinição inválido ou expirado. Solicite um novo link.',
      );
    }

    const user = await this.usersService.findRawById(payload.sub);
    if (!user || user.status !== 'Ativo' || user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException(
        'Link de redefinição inválido ou já utilizado. Solicite um novo link.',
      );
    }

    const expectedBuf = Buffer.from(
      this.passwordFingerprint(user.password),
      'utf8',
    );
    const providedBuf = Buffer.from(payload.ph, 'utf8');
    const fingerprintMatches =
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (!fingerprintMatches) {
      throw new UnauthorizedException(
        'Link de redefinição inválido ou já utilizado. Solicite um novo link.',
      );
    }

    await this.usersService.completePasswordReset(user.id, newPassword);

    return { userId: user.id, email: user.email };
  }

  /**
   * Decodes a session token on logout and increments the user's tokenVersion
   * in the database so that the JWT is immediately revoked server-side even
   * before its 1-hour expiry.
   */
  async revokeTokenIfPresent(token?: string): Promise<string | null> {
    if (!token) return null;
    try {
      const payload = this.jwtService.verify<{ sub?: string }>(token, {
        algorithms: ['HS256'],
      });
      if (payload?.sub) {
        await this.usersService.incrementTokenVersion(payload.sub);
        return payload.sub;
      }
    } catch {
      // Token already expired or invalid — nothing to revoke
    }
    return null;
  }

  issueTwoFactorChallenge(user: { id: string; tokenVersion?: number }): string {
    return this.jwtService.sign(
      {
        purpose: '2fa-login',
        sub: user.id,
        tv: user.tokenVersion ?? 0,
      },
      { expiresIn: '5m', algorithm: 'HS256' },
    );
  }

  async verifyTwoFactorChallenge(
    challengeToken: string,
    code: string,
  ): Promise<{
    user: Omit<User, 'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'>;
    usedRecoveryCode: boolean;
  }> {
    if (!this.twoFactorService) {
      throw new UnauthorizedException('Serviço 2FA indisponível.');
    }

    let payload: TwoFactorChallengePayload;
    try {
      payload = this.jwtService.verify<TwoFactorChallengePayload>(
        challengeToken,
        { algorithms: ['HS256'] },
      );
    } catch {
      throw new UnauthorizedException(
        'Desafio de verificação expirado ou inválido. Faça login novamente.',
      );
    }

    if (
      payload?.purpose !== '2fa-login' ||
      typeof payload.sub !== 'string' ||
      typeof payload.tv !== 'number'
    ) {
      throw new UnauthorizedException(
        'Desafio de verificação inválido. Faça login novamente.',
      );
    }

    const rawUser = await this.usersService.findRawById(payload.sub);
    if (
      !rawUser ||
      rawUser.status !== 'Ativo' ||
      rawUser.tokenVersion !== payload.tv ||
      !rawUser.twoFactorEnabled ||
      !rawUser.twoFactorSecret
    ) {
      throw new UnauthorizedException(
        'Sessão de verificação inválida ou expirada. Faça login novamente.',
      );
    }

    const plainSecret = this.twoFactorService.decryptSecret(
      rawUser.twoFactorSecret,
    );
    const totpValid = this.twoFactorService.verifyTotp(
      plainSecret,
      code,
      rawUser.id,
    );

    let usedRecoveryCode = false;
    if (!totpValid) {
      const recoveryMatch = this.twoFactorService.matchRecoveryCode(
        rawUser.id,
        code,
        rawUser.twoFactorRecoveryCodes ?? [],
      );
      if (!recoveryMatch.matched) {
        throw new UnauthorizedException(
          'Código de verificação ou código de recuperação inválido.',
        );
      }
      usedRecoveryCode = true;
      await this.usersService.updateTwoFactorRecoveryCodes(
        rawUser.id,
        recoveryMatch.remainingHashes,
      );
    }

    const safeUser: Partial<User> = { ...rawUser };
    delete safeUser.password;
    delete safeUser.twoFactorSecret;
    delete safeUser.twoFactorRecoveryCodes;

    return {
      user: safeUser as Omit<
        User,
        'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'
      >,
      usedRecoveryCode,
    };
  }

  createTwoFactorSetupToken(userId: string, encryptedSecret: string): string {
    return this.jwtService.sign(
      {
        purpose: '2fa-setup',
        sub: userId,
        encSecret: encryptedSecret,
      },
      { expiresIn: '10m', algorithm: 'HS256' },
    );
  }

  verifyTwoFactorSetupToken(token: string, expectedUserId: string): string {
    let payload: TwoFactorSetupPayload;
    try {
      payload = this.jwtService.verify<TwoFactorSetupPayload>(token, {
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException(
        'Token de configuração 2FA expirado. Gere um novo QR Code.',
      );
    }

    if (
      payload?.purpose !== '2fa-setup' ||
      payload.sub !== expectedUserId ||
      typeof payload.encSecret !== 'string' ||
      !payload.encSecret
    ) {
      throw new UnauthorizedException('Token de configuração 2FA inválido.');
    }

    return payload.encSecret;
  }
}
