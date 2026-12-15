import {
  Controller,
  Get,
  Post,
  Body,
  UnauthorizedException,
  UsePipes,
  UseGuards,
  Request,
  Req,
  Response,
  HttpCode,
  HttpException,
  HttpStatus,
  Optional,
  BadRequestException,
} from '@nestjs/common';
import type {
  Request as ExpressRequest,
  Response as ExpressResponse,
} from 'express';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';
import { Role, type User } from '@prisma/client';
import { UsersService } from '../users/users.service';
import { type AuthenticatedRequest } from './auth.types';
import { z } from 'zod';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

import { SkipCsrf } from './csrf.guard';
import { LoginThrottleService } from './login-throttle.service';
import {
  TwoFactorService,
  TWO_FACTOR_ALLOWED_ROLES,
} from './two-factor.service';
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from './password-policy';

// Login accepts any non-empty password on purpose: accounts created before the
// stronger policy may still have shorter passwords and must be able to log in.
// The strength policy is enforced where passwords are SET (reset / user admin).
const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});

type LoginDto = z.infer<typeof loginSchema>;

const resetPasswordSchema = z.object({
  identifier: z.string(),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});
type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});
type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

const forgotPasswordSchema = z.object({
  email: z.email(),
});
type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

const confirmResetPasswordSchema = z.object({
  token: z.string().min(10).max(2048),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(MAX_PASSWORD_LENGTH),
});
type ConfirmResetPasswordDto = z.infer<typeof confirmResetPasswordSchema>;

const loginTwoFactorSchema = z
  .object({
    challengeToken: z.string().min(10).max(2048),
    code: z.string().trim().min(6).max(32),
  })
  .strip();
type LoginTwoFactorDto = z.infer<typeof loginTwoFactorSchema>;

const enableTwoFactorSchema = z
  .object({
    setupToken: z.string().min(10).max(2048),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Informe o código de 6 dígitos do aplicativo.'),
    currentPassword: z.string().min(1).max(128),
  })
  .strip();
type EnableTwoFactorDto = z.infer<typeof enableTwoFactorSchema>;

const disableTwoFactorSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    code: z.string().trim().min(6).max(32),
  })
  .strip();
type DisableTwoFactorDto = z.infer<typeof disableTwoFactorSchema>;

const regenerateRecoverySchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Informe o código atual de 6 dígitos do aplicativo.'),
  })
  .strip();
type RegenerateRecoveryDto = z.infer<typeof regenerateRecoverySchema>;

const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 5;

const isProduction = process.env.NODE_ENV === 'production';
// Cookie name follows __Host- prefix convention for enhanced security in production.
// During development, we drop the prefix so browsers accept it over plain HTTP (e.g. when testing on mobile devices via local IP).
const SESSION_COOKIE = isProduction ? '__Host-assec_session' : 'assec_session';

@Controller('auth')
export class AuthController {
  private readonly resetThrottle = new Map<
    string,
    { count: number; resetAt: number }
  >();

  constructor(
    private authService: AuthService,
    private usersService: UsersService,
    private loginThrottle: LoginThrottleService,
    @Optional() private twoFactorService?: TwoFactorService,
  ) {}

  private formatPublicUser(
    userPublic: Omit<
      User,
      'password' | 'twoFactorSecret' | 'twoFactorRecoveryCodes'
    >,
  ) {
    return {
      id: userPublic.id,
      name: userPublic.name,
      email: userPublic.email,
      role: userPublic.role,
      status: userPublic.status,
      photoUrl: userPublic.photoUrl ?? null,
      avatarUrl: userPublic.avatarUrl ?? null,
      specialty: userPublic.specialty ?? null,
      org: userPublic.org ?? null,
      matricula: userPublic.matricula ?? null,
      mustChangePassword:
        (userPublic as { mustChangePassword?: boolean }).mustChangePassword ??
        false,
      twoFactorEnabled:
        (userPublic as { twoFactorEnabled?: boolean }).twoFactorEnabled ??
        false,
      since: (userPublic.since ?? new Date()).toISOString(),
      createdAt: (userPublic.createdAt ?? new Date()).toISOString(),
      updatedAt: (userPublic.updatedAt ?? new Date()).toISOString(),
    };
  }

  private setSessionAndCsrfCookies(
    res: ExpressResponse,
    accessToken: string,
  ): void {
    res.cookie(SESSION_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    const csrfToken = crypto.randomBytes(32).toString('hex');
    res.cookie('assec_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });
  }

  private assertResetAllowed(key: string): void {
    const now = Date.now();
    if (this.resetThrottle.size > 500) {
      for (const [k, entry] of this.resetThrottle.entries()) {
        if (entry.resetAt <= now) this.resetThrottle.delete(k);
      }
    }
    const existing = this.resetThrottle.get(key);
    if (!existing || existing.resetAt <= now) {
      this.resetThrottle.set(key, { count: 1, resetAt: now + RESET_WINDOW_MS });
      return;
    }
    if (existing.count >= RESET_MAX_ATTEMPTS) {
      throw new HttpException(
        'Muitas solicitações. Aguarde alguns minutos e tente novamente.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    existing.count += 1;
  }

  @SkipCsrf()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) loginDto: LoginDto,
    @Response({ passthrough: true }) res: ExpressResponse,
    @Req() req?: ExpressRequest,
  ) {
    // req.ip honours `trust proxy` (set in main.ts), so it is the real client IP
    const clientIp = req?.ip ?? 'unknown';
    const userAgent =
      typeof req?.headers?.['user-agent'] === 'string'
        ? req.headers['user-agent']
        : undefined;

    // Reject early (429) when this account or IP is locked after repeated failures
    this.loginThrottle.assertAllowed(loginDto.email, clientIp);

    const user = await this.authService.validateUser(
      loginDto.email,
      loginDto.password,
    );

    if (!user) {
      this.loginThrottle.recordFailure(loginDto.email, clientIp);
      await this.usersService.recordAuthEvent?.({
        action: 'LOGIN_FAILED',
        email: loginDto.email,
        ipAddress: clientIp,
        userAgent,
      });
      // One generic message for unknown e-mail, wrong password and suspended
      // account: the response must not reveal which accounts exist.
      throw new UnauthorizedException(
        'E-mail ou senha incorretos, ou acesso indisponível. Em caso de dúvida, entre em contato com a ASSEC.',
      );
    }

    this.loginThrottle.recordSuccess(loginDto.email);

    if ((user as { twoFactorEnabled?: boolean }).twoFactorEnabled) {
      const challengeToken = this.authService.issueTwoFactorChallenge(user);
      await this.usersService.recordAuthEvent?.({
        userId: user.id,
        email: user.email,
        action: 'LOGIN_2FA_CHALLENGE',
        ipAddress: clientIp,
        userAgent,
      });
      return {
        requiresTwoFactor: true,
        challengeToken,
      };
    }

    const { access_token, user: userPublic } = this.authService.login(user);

    await this.usersService.recordAuthEvent?.({
      userId: userPublic.id,
      email: userPublic.email,
      action: 'LOGIN_SUCCESS',
      ipAddress: clientIp,
      userAgent,
    });

    this.setSessionAndCsrfCookies(res, access_token);

    // Return public user data only; token is set in HttpOnly cookie
    return {
      user: this.formatPublicUser(userPublic),
    };
  }

  @SkipCsrf()
  @Post('login/2fa')
  @HttpCode(HttpStatus.OK)
  async loginTwoFactor(
    @Body(new ZodValidationPipe(loginTwoFactorSchema)) dto: LoginTwoFactorDto,
    @Response({ passthrough: true }) res: ExpressResponse,
    @Req() req?: ExpressRequest,
  ) {
    const clientIp = req?.ip ?? 'unknown';
    const userAgent =
      typeof req?.headers?.['user-agent'] === 'string'
        ? req.headers['user-agent']
        : undefined;
    const throttleKey = `2fa:${crypto.createHash('sha256').update(dto.challengeToken).digest('hex').slice(0, 16)}`;

    this.loginThrottle.assertAllowed(throttleKey, clientIp);

    let verified: Awaited<ReturnType<AuthService['verifyTwoFactorChallenge']>>;
    try {
      verified = await this.authService.verifyTwoFactorChallenge(
        dto.challengeToken,
        dto.code,
      );
    } catch (error) {
      this.loginThrottle.recordFailure(throttleKey, clientIp);
      await this.usersService.recordAuthEvent?.({
        action: 'LOGIN_2FA_FAILED',
        ipAddress: clientIp,
        userAgent,
      });
      throw error;
    }

    this.loginThrottle.recordSuccess(throttleKey);
    const { access_token, user: userPublic } = this.authService.login(
      verified.user,
    );

    await this.usersService.recordAuthEvent?.({
      userId: userPublic.id,
      email: userPublic.email,
      action: verified.usedRecoveryCode
        ? 'LOGIN_2FA_RECOVERY_USED'
        : 'LOGIN_2FA_SUCCESS',
      ipAddress: clientIp,
      userAgent,
    });

    this.setSessionAndCsrfCookies(res, access_token);

    return {
      user: this.formatPublicUser(userPublic),
      usedRecoveryCode: verified.usedRecoveryCode,
    };
  }

  @Get('2fa/status')
  @UseGuards(AuthGuard)
  async getTwoFactorStatus(@Request() req: AuthenticatedRequest) {
    const rawUser = await this.usersService.findRawById(req.user.sub);
    if (!rawUser) {
      throw new UnauthorizedException('Usuário não encontrado.');
    }
    return {
      enabled: rawUser.twoFactorEnabled,
      eligible: TWO_FACTOR_ALLOWED_ROLES.includes(rawUser.role),
      remainingRecoveryCodes: rawUser.twoFactorRecoveryCodes?.length ?? 0,
    };
  }

  @Post('2fa/setup')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...TWO_FACTOR_ALLOWED_ROLES)
  async setupTwoFactor(@Request() req: AuthenticatedRequest) {
    if (!this.twoFactorService) {
      throw new BadRequestException('Serviço 2FA não configurado.');
    }
    const secret = this.twoFactorService.generateSecret();
    const encSecret = this.twoFactorService.encryptSecret(secret);
    const setupToken = this.authService.createTwoFactorSetupToken(
      req.user.sub,
      encSecret,
    );
    const otpauthUrl = this.twoFactorService.buildOtpAuthUri(
      req.user.email,
      secret,
    );

    return {
      setupToken,
      secret,
      otpauthUrl,
    };
  }

  @Post('2fa/enable')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...TWO_FACTOR_ALLOWED_ROLES)
  @HttpCode(HttpStatus.OK)
  async enableTwoFactor(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(enableTwoFactorSchema)) dto: EnableTwoFactorDto,
    @Response({ passthrough: true }) res: ExpressResponse,
  ) {
    if (!this.twoFactorService) {
      throw new BadRequestException('Serviço 2FA não configurado.');
    }

    const rawUser = await this.usersService.findRawById(req.user.sub);
    if (!rawUser || rawUser.status !== 'Ativo') {
      throw new UnauthorizedException('Usuário não autorizado.');
    }

    const passwordOk = await bcrypt.compare(
      dto.currentPassword,
      rawUser.password,
    );
    if (!passwordOk) {
      throw new UnauthorizedException('Senha atual incorreta.');
    }

    const encSecret = this.authService.verifyTwoFactorSetupToken(
      dto.setupToken,
      req.user.sub,
    );
    const plainSecret = this.twoFactorService.decryptSecret(encSecret);
    const codeOk = this.twoFactorService.verifyTotp(
      plainSecret,
      dto.code,
      req.user.sub,
    );
    if (!codeOk) {
      throw new BadRequestException(
        'Código de 6 dígitos inválido. Confira o horário do dispositivo e tente novamente.',
      );
    }

    const recoveryCodes = this.twoFactorService.generateRecoveryCodes(8);
    const hashes = recoveryCodes.map((c) =>
      this.twoFactorService!.hashRecoveryCode(req.user.sub, c),
    );

    const updatedUser = await this.usersService.enableTwoFactor(
      req.user.sub,
      encSecret,
      hashes,
    );

    const { access_token } = this.authService.login(updatedUser);
    res.cookie(SESSION_COOKIE, access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    await this.usersService.recordAuthEvent?.({
      userId: req.user.sub,
      email: req.user.email,
      action: 'TWO_FACTOR_ENABLED',
      ipAddress:
        (req as AuthenticatedRequest & { ip?: string }).ip ?? 'unknown',
    });

    return {
      enabled: true,
      recoveryCodes,
    };
  }

  @Post('2fa/disable')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...TWO_FACTOR_ALLOWED_ROLES)
  @HttpCode(HttpStatus.OK)
  async disableTwoFactor(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(disableTwoFactorSchema))
    dto: DisableTwoFactorDto,
    @Response({ passthrough: true }) res: ExpressResponse,
  ) {
    if (!this.twoFactorService) {
      throw new BadRequestException('Serviço 2FA não configurado.');
    }

    const rawUser = await this.usersService.findRawById(req.user.sub);
    if (!rawUser || rawUser.status !== 'Ativo') {
      throw new UnauthorizedException('Usuário não autorizado.');
    }
    if (!rawUser.twoFactorEnabled || !rawUser.twoFactorSecret) {
      throw new BadRequestException('2FA já está desativado nesta conta.');
    }

    const passwordOk = await bcrypt.compare(
      dto.currentPassword,
      rawUser.password,
    );
    if (!passwordOk) {
      throw new UnauthorizedException('Senha atual incorreta.');
    }

    const plainSecret = this.twoFactorService.decryptSecret(
      rawUser.twoFactorSecret,
    );
    const totpOk = this.twoFactorService.verifyTotp(
      plainSecret,
      dto.code,
      req.user.sub,
    );
    const recoveryOk = totpOk
      ? false
      : this.twoFactorService.matchRecoveryCode(
          req.user.sub,
          dto.code,
          rawUser.twoFactorRecoveryCodes ?? [],
        ).matched;

    if (!totpOk && !recoveryOk) {
      throw new UnauthorizedException(
        'Código de verificação ou código de recuperação inválido.',
      );
    }

    const updatedUser = await this.usersService.disableTwoFactor(req.user.sub);
    const { access_token } = this.authService.login(updatedUser);
    res.cookie(SESSION_COOKIE, access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    await this.usersService.recordAuthEvent?.({
      userId: req.user.sub,
      email: req.user.email,
      action: 'TWO_FACTOR_DISABLED',
      ipAddress:
        (req as AuthenticatedRequest & { ip?: string }).ip ?? 'unknown',
    });

    return { enabled: false };
  }

  @Post('2fa/recovery-codes/regenerate')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(...TWO_FACTOR_ALLOWED_ROLES)
  @HttpCode(HttpStatus.OK)
  async regenerateRecoveryCodes(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(regenerateRecoverySchema))
    dto: RegenerateRecoveryDto,
  ) {
    if (!this.twoFactorService) {
      throw new BadRequestException('Serviço 2FA não configurado.');
    }

    const rawUser = await this.usersService.findRawById(req.user.sub);
    if (
      !rawUser ||
      rawUser.status !== 'Ativo' ||
      !rawUser.twoFactorEnabled ||
      !rawUser.twoFactorSecret
    ) {
      throw new BadRequestException(
        'Ative o 2FA antes de gerar novos códigos de recuperação.',
      );
    }

    const passwordOk = await bcrypt.compare(
      dto.currentPassword,
      rawUser.password,
    );
    if (!passwordOk) {
      throw new UnauthorizedException('Senha atual incorreta.');
    }

    const plainSecret = this.twoFactorService.decryptSecret(
      rawUser.twoFactorSecret,
    );
    if (
      !this.twoFactorService.verifyTotp(plainSecret, dto.code, req.user.sub)
    ) {
      throw new UnauthorizedException('Código TOTP de 6 dígitos inválido.');
    }

    const recoveryCodes = this.twoFactorService.generateRecoveryCodes(8);
    const hashes = recoveryCodes.map((c) =>
      this.twoFactorService!.hashRecoveryCode(req.user.sub, c),
    );
    await this.usersService.updateTwoFactorRecoveryCodes(req.user.sub, hashes);

    await this.usersService.recordAuthEvent?.({
      userId: req.user.sub,
      email: req.user.email,
      action: 'TWO_FACTOR_RECOVERY_REGENERATED',
      ipAddress:
        (req as AuthenticatedRequest & { ip?: string }).ip ?? 'unknown',
    });

    return { recoveryCodes };
  }

  @SkipCsrf()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Response({ passthrough: true }) res: ExpressResponse,
    @Req()
    req?: ExpressRequest & { cookies?: Record<string, string> },
  ) {
    // Revoke the session server-side by incrementing tokenVersion if a valid token is present
    const token = req?.cookies?.[SESSION_COOKIE];
    if (token && this.authService.revokeTokenIfPresent) {
      const revokedUserId = await this.authService.revokeTokenIfPresent(token);
      if (revokedUserId) {
        await this.usersService.recordAuthEvent?.({
          userId: revokedUserId,
          action: 'LOGOUT',
          ipAddress: req?.ip ?? 'unknown',
          userAgent:
            typeof req?.headers?.['user-agent'] === 'string'
              ? req.headers['user-agent']
              : undefined,
        });
      }
    }

    // Clear the session cookie — browser will delete it immediately
    res.clearCookie(SESSION_COOKIE, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
    res.clearCookie('assec_user_profile', { path: '/' });
    res.clearCookie('assec_csrf', { path: '/' });
    return { success: true, message: 'Sessão encerrada com sucesso.' };
  }

  /**
   * Generates a CSRF token for use in state-changing requests.
   * Clients should send this token as the X-CSRF-Token header.
   */
  @Get('csrf')
  getCsrfToken(@Response({ passthrough: true }) res: ExpressResponse) {
    const csrfToken = crypto.randomBytes(32).toString('hex');
    // Set as non-HttpOnly so JS can read it (this is the correct CSRF pattern)
    res.cookie('assec_csrf', csrfToken, {
      httpOnly: false,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 1000,
    });
    return { csrfToken };
  }

  // NOTE: the public POST /auth/register endpoint was removed on purpose.
  // It created accounts already `Ativo` (a valid "associado" credential) and
  // returned a session token. Accounts are now created only by an ADMIN
  // (POST /users).

  @Post('change-password')
  @UseGuards(AuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Request()
    req: AuthenticatedRequest & {
      ip?: string;
      headers?: Record<string, string>;
    },
    @Body(new ZodValidationPipe(changePasswordSchema))
    changePasswordDto: ChangePasswordDto,
    @Response({ passthrough: true }) res: ExpressResponse,
  ) {
    const updatedUser = await this.usersService.changeOwnPassword(
      req.user.sub,
      changePasswordDto.currentPassword,
      changePasswordDto.newPassword,
    );

    // Issue a fresh JWT with the incremented tokenVersion so the current
    // browser session remains active while all other sessions are revoked.
    const { access_token } = this.authService.login(updatedUser);
    res.cookie(SESSION_COOKIE, access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 60 * 60 * 1000,
    });

    await this.usersService.recordAuthEvent?.({
      userId: req.user.sub,
      email: req.user.email,
      action: 'PASSWORD_CHANGED',
      ipAddress: req.ip ?? 'unknown',
      userAgent:
        typeof req.headers?.['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined,
    });

    return {
      success: true,
      message: 'Senha alterada com sucesso.',
      mustChangePassword: false,
    };
  }

  @SkipCsrf()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema))
    dto: ForgotPasswordDto,
    @Req() req?: ExpressRequest,
  ) {
    const clientIp = req?.ip ?? 'unknown';
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.assertResetAllowed(`email:${normalizedEmail}`);
    this.assertResetAllowed(`ip:${clientIp}`);

    const result = await this.authService.requestPasswordReset(normalizedEmail);

    if (result.userId) {
      await this.usersService.recordAuthEvent?.({
        userId: result.userId,
        email: normalizedEmail,
        action: 'PASSWORD_RESET_REQUESTED',
        ipAddress: clientIp,
        userAgent:
          typeof req?.headers?.['user-agent'] === 'string'
            ? req.headers['user-agent']
            : undefined,
      });
    }

    return {
      success: true,
      message:
        'Se o e-mail estiver cadastrado e ativo, enviaremos um link para redefinir sua senha em instantes.',
    };
  }

  @SkipCsrf()
  @Post('reset-password/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmPasswordReset(
    @Body(new ZodValidationPipe(confirmResetPasswordSchema))
    dto: ConfirmResetPasswordDto,
    @Req() req?: ExpressRequest,
  ) {
    const result = await this.authService.confirmPasswordReset(
      dto.token,
      dto.newPassword,
    );

    await this.usersService.recordAuthEvent?.({
      userId: result.userId,
      email: result.email,
      action: 'PASSWORD_RESET_COMPLETED',
      ipAddress: req?.ip ?? 'unknown',
      userAgent:
        typeof req?.headers?.['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined,
    });

    return {
      success: true,
      message:
        'Senha redefinida com sucesso! Você já pode entrar com sua nova senha.',
    };
  }

  @Post('reset-password')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @UsePipes(new ZodValidationPipe(resetPasswordSchema))
  async resetPassword(
    @Body() resetPasswordDto: ResetPasswordDto,
    @Request()
    req?: AuthenticatedRequest & {
      ip?: string;
      headers?: Record<string, string>;
    },
  ) {
    const success = await this.usersService.updatePassword(
      resetPasswordDto.identifier,
      resetPasswordDto.newPassword,
    );
    if (!success) {
      throw new UnauthorizedException('User not found');
    }

    await this.usersService.recordAuthEvent?.({
      userId: req?.user?.sub ?? null,
      email: req?.user?.email ?? null,
      action: 'PASSWORD_RESET_BY_ADMIN',
      ipAddress: req?.ip ?? 'unknown',
      metadata: `Identificador redefinido: ${resetPasswordDto.identifier}`,
    });

    return { success: true, message: 'Password updated successfully' };
  }

  @Get('audit-logs')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async getAuditLogs() {
    return this.usersService.findRecentAuthEvents(100);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  async getProfile(@Request() req: AuthenticatedRequest) {
    return this.usersService.findById(req.user.sub);
  }
}
