import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role, UserStatus } from '@prisma/client';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AuthGuard } from '../auth/auth.guard';
import { evictAccountCache } from '../auth/account-cache';
import { CsrfGuard } from '../auth/csrf.guard';
import { UsersService } from '../users/users.service';
import { StorageController } from './storage.controller';
import { StorageService } from './storage.service';
import { UploadThrottleService } from './upload-throttle.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');

const VALID_WEBP_DATA_URL = `data:image/webp;base64,${Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x14, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from('VP8 ', 'ascii'),
]).toString('base64')}`;

describe('StorageController Security Flow (Auth, CSRF, RBAC, Headers & Traversal)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let tempDir: string;

  const mockAccounts: Record<
    string,
    {
      id: string;
      email: string;
      role: Role;
      status: UserStatus;
      tokenVersion: number;
    }
  > = {
    'user-1': {
      id: 'user-1',
      email: 'associado@assecce.com.br',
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
    'admin-1': {
      id: 'admin-1',
      email: 'admin@assecce.com.br',
      role: Role.ADMIN,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'suspended-1': {
      id: 'suspended-1',
      email: 'suspenso@assecce.com.br',
      role: Role.ADMIN,
      status: UserStatus.Suspenso,
      tokenVersion: 1,
    },
  };

  const makeAuthCookies = (userId: string, csrf = 'valid-csrf-token') => {
    const account = mockAccounts[userId];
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
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assec-storage-sec-'));
    process.env.UPLOAD_DIR = tempDir;

    const moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        JwtModule.register({
          secret: 'test-only-ephemeral-jwt-secret-32-chars!!',
          signOptions: { expiresIn: '1h', algorithm: 'HS256' },
        }),
      ],
      controllers: [StorageController],
      providers: [
        StorageService,
        UploadThrottleService,
        AuthGuard,
        { provide: APP_GUARD, useClass: CsrfGuard },
        {
          provide: UsersService,
          useValue: {
            findById: jest.fn((id: string) =>
              Promise.resolve(mockAccounts[id] ?? null),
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
    delete process.env.UPLOAD_DIR;
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('blocks unauthenticated upload with 401 when CSRF is present', async () => {
    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', 'assec_csrf=abc')
      .set('X-CSRF-Token', 'abc')
      .send({ category: 'avatars', dataUrl: VALID_WEBP_DATA_URL })
      .expect(401);
  });

  it('blocks missing or mismatched CSRF token with 403', async () => {
    const { cookieHeader } = makeAuthCookies('user-1');

    // Missing X-CSRF-Token header
    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', cookieHeader)
      .send({ category: 'avatars', dataUrl: VALID_WEBP_DATA_URL })
      .expect(403);

    // Mismatched X-CSRF-Token header
    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', 'wrong-token')
      .send({ category: 'avatars', dataUrl: VALID_WEBP_DATA_URL })
      .expect(403);
  });

  it('rejects suspended account even with valid signed JWT and CSRF', async () => {
    const { cookieHeader, csrf } = makeAuthCookies('suspended-1');

    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrf)
      .send({ category: 'photos', dataUrl: VALID_WEBP_DATA_URL })
      .expect(401);
  });

  it('enforces category RBAC across USER, EDITOR and ADMIN', async () => {
    const userAuth = makeAuthCookies('user-1');
    const editorAuth = makeAuthCookies('editor-1');
    const adminAuth = makeAuthCookies('admin-1');

    // USER can upload avatars
    const userAvatar = await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', userAuth.cookieHeader)
      .set('X-CSRF-Token', userAuth.csrf)
      .send({ category: 'avatars', dataUrl: VALID_WEBP_DATA_URL })
      .expect(201);
    expect(userAvatar.body.url).toMatch(/^\/uploads\/avatars\/.+\.webp$/);

    // USER cannot upload notices, benefits or photos
    for (const cat of ['notices', 'benefits', 'photos'] as const) {
      await request(app.getHttpServer())
        .post('/storage/upload')
        .set('Cookie', userAuth.cookieHeader)
        .set('X-CSRF-Token', userAuth.csrf)
        .send({ category: cat, dataUrl: VALID_WEBP_DATA_URL })
        .expect(403);
    }

    // EDITOR can upload notices & benefits, but NOT card photos
    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', editorAuth.cookieHeader)
      .set('X-CSRF-Token', editorAuth.csrf)
      .send({ category: 'notices', dataUrl: VALID_WEBP_DATA_URL })
      .expect(201);

    await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', editorAuth.cookieHeader)
      .set('X-CSRF-Token', editorAuth.csrf)
      .send({ category: 'photos', dataUrl: VALID_WEBP_DATA_URL })
      .expect(403);

    // ADMIN can upload photos
    const adminPhoto = await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', adminAuth.cookieHeader)
      .set('X-CSRF-Token', adminAuth.csrf)
      .send({ category: 'photos', dataUrl: VALID_WEBP_DATA_URL })
      .expect(201);
    expect(adminPhoto.body.url).toMatch(/^\/uploads\/photos\/.+\.webp$/);
  });

  it('serves uploaded files with strict security headers and blocks unsafe download filenames', async () => {
    const adminAuth = makeAuthCookies('admin-1');
    const uploadRes = await request(app.getHttpServer())
      .post('/storage/upload')
      .set('Cookie', adminAuth.cookieHeader)
      .set('X-CSRF-Token', adminAuth.csrf)
      .send({ category: 'notices', dataUrl: VALID_WEBP_DATA_URL })
      .expect(201);

    const fileRes = await request(app.getHttpServer())
      .get(uploadRes.body.url as string)
      .expect(200);

    expect(fileRes.headers['x-content-type-options']).toBe('nosniff');
    expect(fileRes.headers['content-security-policy']).toBe(
      "default-src 'none'; sandbox",
    );
    expect(fileRes.headers['cross-origin-resource-policy']).toBe('same-origin');
    expect(fileRes.headers['content-type']).toContain('image/webp');

    await request(app.getHttpServer())
      .get('/uploads/notices/not-a-uuid.png')
      .expect(400);
    await request(app.getHttpServer())
      .get('/uploads/unknown/123e4567-e89b-12d3-a456-426614174000.webp')
      .expect(400);
  });
});
