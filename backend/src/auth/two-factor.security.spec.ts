import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role, UserStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import type { App } from 'supertest/types';
import { UsersService } from '../users/users.service';
import { evictAccountCache } from './account-cache';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { CsrfGuard } from './csrf.guard';
import { LoginThrottleService } from './login-throttle.service';
import { RolesGuard } from './roles.guard';
import { TwoFactorService } from './two-factor.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');

interface MockUserRecord {
  id: string;
  email: string;
  password: string;
  name: string;
  displayName: string | null;
  role: Role;
  cpf: string | null;
  rg: string | null;
  matricula: string | null;
  status: UserStatus;
  org: string | null;
  since: Date;
  createdAt: Date;
  updatedAt: Date;
  photoUrl: string | null;
  avatarUrl: string | null;
  specialty: string | null;
  tokenVersion: number;
  mustChangePassword: boolean;
  twoFactorEnabled: boolean;
  twoFactorSecret: string | null;
  twoFactorRecoveryCodes: string[];
}

function extractCookieValue(
  setCookieHeaders: string[] | string | undefined,
  name: string,
): string | null {
  const list = Array.isArray(setCookieHeaders)
    ? setCookieHeaders
    : setCookieHeaders
      ? [setCookieHeaders]
      : [];
  for (const header of list) {
    const match = header.match(new RegExp(`^${name}=([^;]+)`));
    if (match) return decodeURIComponent(match[1]);
  }
  return null;
}

describe('TwoFactor Authentication Security Flow (Setup, Login Challenge, Replay, Recovery & Brute Force)', () => {
  let app: INestApplication<App>;
  let twoFactorService: TwoFactorService;
  let jwtService: JwtService;
  let usersDb: Record<string, MockUserRecord>;

  const PASSWORD = 'StrongPassword#2026';

  beforeEach(async () => {
    evictAccountCache();
    process.env.TWO_FACTOR_ENCRYPTION_KEY =
      'security-test-2fa-encryption-key-32bytes!';

    const hashedPassword = bcrypt.hashSync(PASSWORD, 4);
    const baseDates = {
      since: new Date('2026-01-01T00:00:00Z'),
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    };

    usersDb = {
      'user-1': {
        id: 'user-1',
        email: 'associado@assecce.com.br',
        password: hashedPassword,
        name: 'Associado Comum',
        displayName: null,
        role: Role.USER,
        cpf: null,
        rg: null,
        matricula: '100',
        status: UserStatus.Ativo,
        org: 'PMCE',
        photoUrl: null,
        avatarUrl: null,
        specialty: null,
        tokenVersion: 1,
        mustChangePassword: false,
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorRecoveryCodes: [],
        ...baseDates,
      },
      'admin-1': {
        id: 'admin-1',
        email: 'admin@assecce.com.br',
        password: hashedPassword,
        name: 'Administrador',
        displayName: null,
        role: Role.ADMIN,
        cpf: null,
        rg: null,
        matricula: '001',
        status: UserStatus.Ativo,
        org: 'ASSEC',
        photoUrl: null,
        avatarUrl: null,
        specialty: null,
        tokenVersion: 1,
        mustChangePassword: false,
        twoFactorEnabled: false,
        twoFactorSecret: null,
        twoFactorRecoveryCodes: [],
        ...baseDates,
      },
    };

    const usersServiceMock = {
      findByEmail: jest.fn((email: string) =>
        Promise.resolve(
          Object.values(usersDb).find((u) => u.email === email) ?? null,
        ),
      ),
      findRawById: jest.fn((id: string) =>
        Promise.resolve(usersDb[id] ?? null),
      ),
      findById: jest.fn((id: string) => {
        const u = usersDb[id];
        if (!u) return Promise.resolve(null);
        const {
          password: _p,
          twoFactorSecret: _s,
          twoFactorRecoveryCodes: _r,
          ...pub
        } = u;
        void _p;
        void _s;
        void _r;
        return Promise.resolve(pub);
      }),
      enableTwoFactor: jest.fn(
        (id: string, encryptedSecret: string, recoveryCodeHashes: string[]) => {
          const u = usersDb[id];
          u.twoFactorEnabled = true;
          u.twoFactorSecret = encryptedSecret;
          u.twoFactorRecoveryCodes = recoveryCodeHashes;
          u.tokenVersion += 1;
          evictAccountCache(id);
          return Promise.resolve({ ...u });
        },
      ),
      disableTwoFactor: jest.fn((id: string) => {
        const u = usersDb[id];
        u.twoFactorEnabled = false;
        u.twoFactorSecret = null;
        u.twoFactorRecoveryCodes = [];
        u.tokenVersion += 1;
        evictAccountCache(id);
        return Promise.resolve({ ...u });
      }),
      updateTwoFactorRecoveryCodes: jest.fn(
        (id: string, recoveryCodeHashes: string[]) => {
          usersDb[id].twoFactorRecoveryCodes = recoveryCodeHashes;
          return Promise.resolve();
        },
      ),
      recordAuthEvent: jest.fn().mockResolvedValue(undefined),
      incrementTokenVersion: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        JwtModule.register({
          secret: 'test-only-ephemeral-jwt-secret-32-chars!!',
          signOptions: { expiresIn: '1h', algorithm: 'HS256' },
        }),
      ],
      controllers: [AuthController],
      providers: [
        AuthService,
        TwoFactorService,
        LoginThrottleService,
        AuthGuard,
        RolesGuard,
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: UsersService, useValue: usersServiceMock },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    twoFactorService = moduleRef.get(TwoFactorService);
    jwtService = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    delete process.env.TWO_FACTOR_ENCRYPTION_KEY;
    twoFactorService.resetReplayCache();
    await app.close();
  });

  const signInDirect = async (email: string) => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const session = extractCookieValue(
      res.headers['set-cookie'],
      'assec_session',
    );
    const csrf = extractCookieValue(res.headers['set-cookie'], 'assec_csrf');
    return { body: res.body, session, csrf };
  };

  it('restricts 2FA setup/enable to privileged roles and enforces CSRF protection', async () => {
    const userAuth = await signInDirect('associado@assecce.com.br');
    const adminAuth = await signInDirect('admin@assecce.com.br');

    // Unauthenticated rejected (401)
    await request(app.getHttpServer()).get('/auth/2fa/status').expect(401);

    // Regular USER receives 403 on 2FA setup
    await request(app.getHttpServer())
      .post('/auth/2fa/setup')
      .set(
        'Cookie',
        `assec_session=${userAuth.session}; assec_csrf=${userAuth.csrf}`,
      )
      .set('X-CSRF-Token', userAuth.csrf!)
      .expect(403);

    // Admin without CSRF token rejected (403)
    await request(app.getHttpServer())
      .post('/auth/2fa/setup')
      .set(
        'Cookie',
        `assec_session=${adminAuth.session}; assec_csrf=${adminAuth.csrf}`,
      )
      .expect(403);
  });

  it('completes 2FA setup -> challenge login -> rejects replay & invalid codes -> allows single-use recovery -> enforces brute-force throttle', async () => {
    const adminAuth = await signInDirect('admin@assecce.com.br');
    const adminCookie = `assec_session=${adminAuth.session}; assec_csrf=${adminAuth.csrf}`;

    // 1. Setup 2FA
    const setupRes = await request(app.getHttpServer())
      .post('/auth/2fa/setup')
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminAuth.csrf!)
      .expect(201);

    const { setupToken, secret } = setupRes.body as {
      setupToken: string;
      secret: string;
    };
    const step0 = Math.floor(Date.now() / 1000 / 30);
    const code0 = twoFactorService.generateTotp(secret, step0);

    // Wrong current password blocked on enable (401)
    await request(app.getHttpServer())
      .post('/auth/2fa/enable')
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminAuth.csrf!)
      .send({ setupToken, code: code0, currentPassword: 'WrongPassword!' })
      .expect(401);

    // 2. Enable 2FA cleanly
    const enableRes = await request(app.getHttpServer())
      .post('/auth/2fa/enable')
      .set('Cookie', adminCookie)
      .set('X-CSRF-Token', adminAuth.csrf!)
      .send({ setupToken, code: code0, currentPassword: PASSWORD })
      .expect(200);

    const recoveryCodes = enableRes.body.recoveryCodes as string[];
    expect(recoveryCodes).toHaveLength(8);
    expect(usersDb['admin-1'].twoFactorEnabled).toBe(true);
    expect(usersDb['admin-1'].twoFactorSecret).toMatch(/^v1:/);

    // Ensure GET /auth/me never leaks secret or recovery hashes
    const updatedCookieSession = extractCookieValue(
      enableRes.headers['set-cookie'],
      'assec_session',
    );
    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', `assec_session=${updatedCookieSession}`)
      .expect(200);
    expect(meRes.body.twoFactorEnabled).toBe(true);
    expect(meRes.body).not.toHaveProperty('twoFactorSecret');
    expect(meRes.body).not.toHaveProperty('twoFactorRecoveryCodes');

    // 3. Subsequent login returns challengeToken WITHOUT setting session cookie
    const challengeLoginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@assecce.com.br', password: PASSWORD })
      .expect(200);

    expect(challengeLoginRes.body.requiresTwoFactor).toBe(true);
    const challengeToken = challengeLoginRes.body.challengeToken as string;
    expect(challengeToken).toBeTruthy();
    expect(
      extractCookieValue(
        challengeLoginRes.headers['set-cookie'],
        'assec_session',
      ),
    ).toBeNull();

    // challengeToken cannot be forged as an assec_session cookie!
    await request(app.getHttpServer())
      .get('/auth/me')
      .set('Cookie', `assec_session=${challengeToken}`)
      .expect(401);

    // Verify challengeToken has purpose '2fa-login'
    const decodedChallenge = jwtService.decode<{ purpose: string }>(
      challengeToken,
    );
    expect(decodedChallenge.purpose).toBe('2fa-login');

    // 4. Complete login using valid next TOTP step (code0 was already used during enable!)
    const code1 = twoFactorService.generateTotp(secret, step0 + 1);
    const totpLoginRes = await request(app.getHttpServer())
      .post('/auth/login/2fa')
      .send({ challengeToken, code: code1 })
      .expect(200);
    expect(totpLoginRes.body.usedRecoveryCode).toBe(false);
    expect(
      extractCookieValue(totpLoginRes.headers['set-cookie'], 'assec_session'),
    ).toBeTruthy();

    // Replay of the exact same code1 immediately rejected (401)
    await request(app.getHttpServer())
      .post('/auth/login/2fa')
      .send({ challengeToken, code: code1 })
      .expect(401);

    // 5. Single-use recovery code works once, then cannot be reused
    const recLoginRes = await request(app.getHttpServer())
      .post('/auth/login/2fa')
      .send({ challengeToken, code: recoveryCodes[0] })
      .expect(200);
    expect(recLoginRes.body.usedRecoveryCode).toBe(true);
    expect(usersDb['admin-1'].twoFactorRecoveryCodes).toHaveLength(7);

    await request(app.getHttpServer())
      .post('/auth/login/2fa')
      .send({ challengeToken, code: recoveryCodes[0] })
      .expect(401);

    // 6. Brute-force invalid codes lock out with 429 after 8 failures (1st was recovery reuse above)
    for (let i = 0; i < 7; i++) {
      await request(app.getHttpServer())
        .post('/auth/login/2fa')
        .send({ challengeToken, code: '999999' })
        .expect(401);
    }
    await request(app.getHttpServer())
      .post('/auth/login/2fa')
      .send({ challengeToken, code: '999999' })
      .expect(429);
  });
});
