import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role, UserStatus } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { evictAccountCache } from '../auth/account-cache';
import { AuthGuard } from '../auth/auth.guard';
import { CsrfGuard } from '../auth/csrf.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { PushController } from './push.controller';
import { PushService } from './push.service';

jest.mock('web-push', () => ({
  setVapidDetails: jest.fn(),
  sendNotification: jest.fn().mockResolvedValue({ statusCode: 201 }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');

interface InMemorySub {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: Date;
  updatedAt: Date;
}

describe('PushController Security Flow (Auth, CSRF, SSRF, IDOR & Broadcast RBAC)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let storedSubs: InMemorySub[];

  const accounts: Record<
    string,
    {
      id: string;
      email: string;
      role: Role;
      status: UserStatus;
      tokenVersion: number;
    }
  > = {
    'user-a': {
      id: 'user-a',
      email: 'a@assecce.com.br',
      role: Role.USER,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'user-b': {
      id: 'user-b',
      email: 'b@assecce.com.br',
      role: Role.USER,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'editor-1': {
      id: 'editor-1',
      email: 'editor@assecce.com.br',
      role: Role.EDITOR,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
  };

  const makeAuthCookies = (userId: string, csrf = 'csrf-push-token') => {
    const account = accounts[userId];
    const token = jwtService.sign({
      sub: account.id,
      email: account.email,
      role: account.role,
      tokenVersion: account.tokenVersion,
    });
    return {
      cookieHeader: `assec_session=${token}; assec_csrf=${csrf}`,
      csrf,
    };
  };

  beforeEach(async () => {
    evictAccountCache();
    process.env.VAPID_PUBLIC_KEY = 'BTestPublicKeyForSecuritySpec';
    process.env.VAPID_PRIVATE_KEY = 'TestPrivateKeyForSecuritySpec';

    storedSubs = [
      {
        id: 'sub-a-1',
        userId: 'user-a',
        endpoint: 'https://fcm.googleapis.com/fcm/send/user-a-device',
        p256dh: 'B'.repeat(40),
        auth: 'A'.repeat(16),
        userAgent: 'TestBrowser',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    const prismaMock = {
      pushSubscription: {
        count: jest.fn(({ where }: { where: { userId: string } }) =>
          Promise.resolve(
            storedSubs.filter((s) => s.userId === where.userId).length,
          ),
        ),
        upsert: jest.fn(
          ({
            where,
            create,
            update,
          }: {
            where: { endpoint: string };
            create: Omit<InMemorySub, 'id' | 'createdAt' | 'updatedAt'>;
            update: Partial<InMemorySub>;
          }) => {
            const idx = storedSubs.findIndex(
              (s) => s.endpoint === where.endpoint,
            );
            if (idx >= 0) {
              storedSubs[idx] = {
                ...storedSubs[idx],
                ...update,
                updatedAt: new Date(),
              };
              return Promise.resolve(storedSubs[idx]);
            }
            const item: InMemorySub = {
              id: `sub-new-${storedSubs.length + 1}`,
              ...create,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            storedSubs.push(item);
            return Promise.resolve(item);
          },
        ),
        findMany: jest.fn(({ where }: { where?: { userId?: string } } = {}) =>
          Promise.resolve(
            storedSubs.filter(
              (s) => where?.userId === undefined || s.userId === where.userId,
            ),
          ),
        ),
        deleteMany: jest.fn(
          ({
            where,
          }: {
            where: {
              userId?: string;
              endpoint?: string;
              id?: { in: string[] };
            };
          }) => {
            const before = storedSubs.length;
            storedSubs = storedSubs.filter((s) => {
              if (where.id?.in && where.id.in.includes(s.id)) return false;
              if (
                where.userId !== undefined &&
                where.endpoint !== undefined &&
                s.userId === where.userId &&
                s.endpoint === where.endpoint
              ) {
                return false;
              }
              return true;
            });
            return Promise.resolve({ count: before - storedSubs.length });
          },
        ),
        delete: jest.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        JwtModule.register({
          secret: 'test-only-ephemeral-jwt-secret-32-chars!!',
          signOptions: { expiresIn: '1h', algorithm: 'HS256' },
        }),
      ],
      controllers: [PushController],
      providers: [
        PushService,
        AuthGuard,
        RolesGuard,
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: UsersService,
          useValue: {
            findById: jest.fn((id: string) =>
              Promise.resolve(accounts[id] ?? null),
            ),
          },
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterEach(async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    await app.close();
  });

  it('rejects unauthenticated requests (401) and missing/invalid CSRF tokens (403)', async () => {
    await request(app.getHttpServer()).get('/push/config').expect(401);

    const authA = makeAuthCookies('user-a');
    await request(app.getHttpServer())
      .post('/push/subscribe')
      .set('Cookie', authA.cookieHeader)
      .send({
        endpoint: 'https://fcm.googleapis.com/fcm/send/dev-1',
        keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(16) },
      })
      .expect(403);
  });

  it('blocks SSRF push endpoints (localhost, metadata IP, HTTP) with 400', async () => {
    const authA = makeAuthCookies('user-a');

    for (const badEndpoint of [
      'http://fcm.googleapis.com/fcm/send/dev',
      'https://127.0.0.1/hook',
      'https://169.254.169.254/latest/meta-data',
      'https://backend:3001/internal',
    ]) {
      await request(app.getHttpServer())
        .post('/push/subscribe')
        .set('Cookie', authA.cookieHeader)
        .set('X-CSRF-Token', authA.csrf)
        .send({
          endpoint: badEndpoint,
          keys: { p256dh: 'B'.repeat(40), auth: 'A'.repeat(16) },
        })
        .expect(400);
    }
  });

  it('prevents IDOR & Mass Assignment on subscribe/unsubscribe across users', async () => {
    const authB = makeAuthCookies('user-b');

    // User B tries to inject userId='user-a' -> still binds strictly to user-b
    await request(app.getHttpServer())
      .post('/push/subscribe')
      .set('Cookie', authB.cookieHeader)
      .set('X-CSRF-Token', authB.csrf)
      .send({
        userId: 'user-a',
        endpoint: 'https://fcm.googleapis.com/fcm/send/user-b-device',
        keys: { p256dh: 'C'.repeat(40), auth: 'D'.repeat(16) },
      })
      .expect(201);

    const bSub = storedSubs.find((s) => s.endpoint.endsWith('user-b-device'));
    expect(bSub?.userId).toBe('user-b');

    // User B tries to unsubscribe User A's endpoint -> must remove 0
    const delRes = await request(app.getHttpServer())
      .delete('/push/subscribe')
      .set('Cookie', authB.cookieHeader)
      .set('X-CSRF-Token', authB.csrf)
      .send({ endpoint: 'https://fcm.googleapis.com/fcm/send/user-a-device' })
      .expect(200);
    expect(delRes.body.removed).toBe(0);
    expect(storedSubs.some((s) => s.endpoint.endsWith('user-a-device'))).toBe(
      true,
    );
  });

  it('enforces broadcast RBAC and rejects external redirect URLs (open redirect defense)', async () => {
    const authUser = makeAuthCookies('user-a');
    const authEditor = makeAuthCookies('editor-1');

    // Regular member blocked on broadcast (403)
    await request(app.getHttpServer())
      .post('/push/broadcast')
      .set('Cookie', authUser.cookieHeader)
      .set('X-CSRF-Token', authUser.csrf)
      .send({ title: 'Aviso', body: 'Conteúdo do aviso' })
      .expect(403);

    // External URL rejected even for EDITOR (400)
    await request(app.getHttpServer())
      .post('/push/broadcast')
      .set('Cookie', authEditor.cookieHeader)
      .set('X-CSRF-Token', authEditor.csrf)
      .send({
        title: 'Phishing',
        body: 'Clique aqui',
        url: 'https://evil.example.com',
      })
      .expect(400);

    // Valid internal path broadcast succeeds for EDITOR
    const okRes = await request(app.getHttpServer())
      .post('/push/broadcast')
      .set('Cookie', authEditor.cookieHeader)
      .set('X-CSRF-Token', authEditor.csrf)
      .send({
        title: 'Comunicado Oficial',
        body: 'Confira a nova assembleia.',
        url: '/noticias/123',
      })
      .expect(200);
    expect(okRes.body.sent).toBe(1);
  });
});
