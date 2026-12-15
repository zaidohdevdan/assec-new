import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import {
  DependentRelationship,
  DependentStatus,
  Role,
  UserStatus,
} from '@prisma/client';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { evictAccountCache } from '../auth/account-cache';
import { AuthGuard } from '../auth/auth.guard';
import { CsrfGuard } from '../auth/csrf.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { UploadThrottleService } from '../storage/upload-throttle.service';
import { UsersService } from '../users/users.service';
import { DependentsController } from './dependents.controller';
import { makeValidCpf } from './dependents.service.spec';
import { DependentsService } from './dependents.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');

const VALID_PDF_DATA_URL = `data:application/pdf;base64,${Buffer.from('%PDF-1.7\n%Comprovante\n', 'ascii').toString('base64')}`;

interface InMemoryDependent {
  id: string;
  userId: string;
  name: string;
  relationship: DependentRelationship;
  birthDate: Date;
  cpf: string | null;
  status: DependentStatus;
  active: boolean;
  documentKey: string | null;
  documentMimeType: string | null;
  reviewNotes: string | null;
  reviewedById: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

describe('DependentsController Security Flow (Upload, Anti-DoS, Approval RBAC, IDOR & Private Docs)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let storageService: StorageService;
  let throttleService: UploadThrottleService;
  let storedDependents: InMemoryDependent[];
  let tempDir: string;

  const accounts: Record<
    string,
    {
      id: string;
      name: string;
      email: string;
      matricula: string | null;
      org: string | null;
      cpf: string | null;
      role: Role;
      status: UserStatus;
      tokenVersion: number;
    }
  > = {
    'user-a': {
      id: 'user-a',
      name: 'Titular A',
      email: 'a@assecce.com.br',
      matricula: '1001',
      org: 'PMCE',
      cpf: makeValidCpf('111222333'),
      role: Role.USER,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'user-b': {
      id: 'user-b',
      name: 'Titular B',
      email: 'b@assecce.com.br',
      matricula: '1002',
      org: 'PCCE',
      cpf: makeValidCpf('444555666'),
      role: Role.USER,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'professional-1': {
      id: 'professional-1',
      name: 'Profissional',
      email: 'prof@assecce.com.br',
      matricula: null,
      org: null,
      cpf: null,
      role: Role.PROFESSIONAL,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'editor-1': {
      id: 'editor-1',
      name: 'Editor Imprensa',
      email: 'editor@assecce.com.br',
      matricula: '2001',
      org: 'ASSEC',
      cpf: null,
      role: Role.EDITOR,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'president-1': {
      id: 'president-1',
      name: 'Presidente ASSEC',
      email: 'pres@assecce.com.br',
      matricula: '2002',
      org: 'ASSEC',
      cpf: null,
      role: Role.PRESIDENT,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'admin-1': {
      id: 'admin-1',
      name: 'Administrador',
      email: 'admin@assecce.com.br',
      matricula: '2003',
      org: 'ASSEC',
      cpf: null,
      role: Role.ADMIN,
      status: UserStatus.Ativo,
      tokenVersion: 1,
    },
    'suspended-1': {
      id: 'suspended-1',
      name: 'Suspenso',
      email: 'susp@assecce.com.br',
      matricula: null,
      org: null,
      cpf: null,
      role: Role.USER,
      status: UserStatus.Suspenso,
      tokenVersion: 1,
    },
  };

  const makeAuthCookies = (
    userId: string,
    csrf = 'csrf-secret',
    tokenVersionOverride?: number,
  ) => {
    const account = accounts[userId];
    const token = jwtService.sign({
      sub: account.id,
      email: account.email,
      role: account.role,
      tokenVersion: tokenVersionOverride ?? account.tokenVersion,
    });
    return {
      cookieHeader: `assec_session=${token}; assec_csrf=${csrf}`,
      csrf,
    };
  };

  beforeEach(async () => {
    evictAccountCache();
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assec-dep-sec-'));
    process.env.UPLOAD_DIR = tempDir;

    storedDependents = [];

    const prismaMock = {
      user: {
        findUnique: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(accounts[where.id] ? { id: where.id } : null),
        ),
      },
      notification: {
        create: jest.fn().mockResolvedValue({}),
      },
      dependent: {
        findMany: jest.fn(
          ({
            where,
          }: {
            where?: { userId?: string; status?: DependentStatus };
          }) => {
            const list = storedDependents
              .filter(
                (d) =>
                  (where?.userId === undefined || d.userId === where.userId) &&
                  (where?.status === undefined || d.status === where.status),
              )
              .map((d) => ({
                ...d,
                user: accounts[d.userId],
                reviewedBy: d.reviewedById
                  ? {
                      id: d.reviewedById,
                      name: accounts[d.reviewedById]?.name ?? 'Revisor',
                      role: accounts[d.reviewedById]?.role ?? Role.ADMIN,
                    }
                  : null,
              }));
            return Promise.resolve(list);
          },
        ),
        count: jest.fn(
          ({
            where,
          }: {
            where: { userId?: string; status?: DependentStatus };
          }) =>
            Promise.resolve(
              storedDependents.filter(
                (d) =>
                  (where?.userId === undefined || d.userId === where.userId) &&
                  (where?.status === undefined || d.status === where.status),
              ).length,
            ),
        ),
        findFirst: jest.fn(
          ({
            where,
          }: {
            where: {
              id?: string;
              userId?: string;
              cpf?: string;
              NOT?: { id: string };
            };
          }) => {
            const match = storedDependents.find(
              (d) =>
                (where.id === undefined || d.id === where.id) &&
                (where.userId === undefined || d.userId === where.userId) &&
                (where.cpf === undefined || d.cpf === where.cpf) &&
                (where.NOT === undefined || d.id !== where.NOT.id),
            );
            return Promise.resolve(match ?? null);
          },
        ),
        findUnique: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(
            storedDependents.find((d) => d.id === where.id) ?? null,
          ),
        ),
        create: jest.fn(
          ({
            data,
          }: {
            data: Omit<InMemoryDependent, 'id' | 'createdAt' | 'updatedAt'>;
          }) => {
            const item: InMemoryDependent = {
              ...data,
              id: `dep-new-${storedDependents.length + 1}`,
              createdAt: new Date(),
              updatedAt: new Date(),
            };
            storedDependents.push(item);
            return Promise.resolve(item);
          },
        ),
        update: jest.fn(
          ({
            where,
            data,
          }: {
            where: { id: string };
            data: Partial<InMemoryDependent>;
          }) => {
            const idx = storedDependents.findIndex((d) => d.id === where.id);
            storedDependents[idx] = { ...storedDependents[idx], ...data };
            return Promise.resolve({
              ...storedDependents[idx],
              user: accounts[storedDependents[idx].userId],
              reviewedBy: storedDependents[idx].reviewedById
                ? {
                    id: storedDependents[idx].reviewedById,
                    name:
                      accounts[storedDependents[idx].reviewedById]?.name ??
                      'Revisor',
                    role:
                      accounts[storedDependents[idx].reviewedById]?.role ??
                      Role.ADMIN,
                  }
                : null,
            });
          },
        ),
        delete: jest.fn(({ where }: { where: { id: string } }) => {
          const idx = storedDependents.findIndex((d) => d.id === where.id);
          const [removed] = storedDependents.splice(idx, 1);
          return Promise.resolve(removed);
        }),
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
      controllers: [DependentsController],
      providers: [
        DependentsService,
        StorageService,
        UploadThrottleService,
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
    storageService = moduleRef.get(StorageService);
    throttleService = moduleRef.get(UploadThrottleService);

    // Seed an existing dependent with a real stored private document for User A
    const seededDoc =
      await storageService.savePrivateDocument(VALID_PDF_DATA_URL);
    storedDependents.push({
      id: 'dep-a-1',
      userId: 'user-a',
      name: 'Dependente de A',
      relationship: DependentRelationship.CONJUGE,
      birthDate: new Date('1990-01-10T00:00:00Z'),
      cpf: makeValidCpf('111222333'),
      status: DependentStatus.PENDENTE,
      active: false,
      documentKey: seededDoc.key,
      documentMimeType: seededDoc.mimeType,
      reviewNotes: null,
      reviewedById: null,
      reviewedAt: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
      updatedAt: new Date('2026-01-01T00:00:00Z'),
    });
  });

  afterEach(async () => {
    delete process.env.UPLOAD_DIR;
    throttleService.reset();
    await app.close();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('rejects unauthenticated requests across member and document endpoints (401)', async () => {
    await request(app.getHttpServer()).get('/dependents/me').expect(401);
    await request(app.getHttpServer())
      .get('/dependents/dep-a-1/document')
      .expect(401);

    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', 'assec_csrf=tok')
      .set('X-CSRF-Token', 'tok')
      .send({
        name: 'Anon',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
        documentDataUrl: VALID_PDF_DATA_URL,
      })
      .expect(401);
  });

  it('blocks state-changing dependent operations without valid CSRF token (403)', async () => {
    const authA = makeAuthCookies('user-a');

    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .send({
        name: 'Sem CSRF',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
        documentDataUrl: VALID_PDF_DATA_URL,
      })
      .expect(403);

    await request(app.getHttpServer())
      .delete('/dependents/me/dep-a-1')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', 'mismatched')
      .expect(403);
  });

  it('requires valid non-spoofed supporting document on POST /dependents/me (400)', async () => {
    const authA = makeAuthCookies('user-a');

    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        name: 'Sem Anexo',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
      })
      .expect(400);

    const htmlSpoofedPdf = `data:application/pdf;base64,${Buffer.from('<html><script>evil()</script></html>').toString('base64')}`;
    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        name: 'Spoofed PDF',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
        documentDataUrl: htmlSpoofedPdf,
      })
      .expect(400);
  });

  it('prevents self-approval and userId mass assignment on create & member edit', async () => {
    const authA = makeAuthCookies('user-a');

    const createRes = await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        userId: 'user-b',
        status: 'APROVADO',
        active: true,
        reviewNotes: 'Auto-aprovado',
        name: 'Filho Legítimo de A',
        relationship: 'FILHO',
        birthDate: '2016-05-20',
        documentDataUrl: VALID_PDF_DATA_URL,
      })
      .expect(201);

    expect(createRes.body.userId).toBe('user-a');
    expect(createRes.body.status).toBe('PENDENTE');
    expect(createRes.body.active).toBe(false);
    expect(createRes.body.reviewNotes).toBeNull();

    const patchRes = await request(app.getHttpServer())
      .patch(`/dependents/me/${createRes.body.id}`)
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        name: 'Filho Editado',
        status: 'APROVADO',
        active: true,
      })
      .expect(200);

    expect(patchRes.body.status).toBe('PENDENTE');
    expect(patchRes.body.active).toBe(false);
  });

  it('enforces anti-DoS upload throttle (429 on 6th document upload within 15m)', async () => {
    const authA = makeAuthCookies('user-a');

    for (let i = 0; i < 5; i++) {
      await request(app.getHttpServer())
        .post('/dependents/me')
        .set('Cookie', authA.cookieHeader)
        .set('X-CSRF-Token', authA.csrf)
        .send({
          name: `Filho ${i}`,
          relationship: 'FILHO',
          birthDate: '2018-01-01',
          documentDataUrl: VALID_PDF_DATA_URL,
        })
        .expect(201);
    }

    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        name: 'Filho Flood DoS',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
        documentDataUrl: VALID_PDF_DATA_URL,
      })
      .expect(429);
  });

  it('prevents cross-user IDOR on listing, editing, deleting and private document download', async () => {
    const authB = makeAuthCookies('user-b');
    const authProf = makeAuthCookies('professional-1');

    const listRes = await request(app.getHttpServer())
      .get('/dependents/me')
      .set('Cookie', authB.cookieHeader)
      .expect(200);
    expect(listRes.body).toEqual([]);

    await request(app.getHttpServer())
      .patch('/dependents/me/dep-a-1')
      .set('Cookie', authB.cookieHeader)
      .set('X-CSRF-Token', authB.csrf)
      .send({ name: 'Alterado por B' })
      .expect(404);

    await request(app.getHttpServer())
      .delete('/dependents/me/dep-a-1')
      .set('Cookie', authB.cookieHeader)
      .set('X-CSRF-Token', authB.csrf)
      .expect(404);

    // Other associate and non-reviewer roles cannot access private document
    await request(app.getHttpServer())
      .get('/dependents/dep-a-1/document')
      .set('Cookie', authB.cookieHeader)
      .expect(403);

    await request(app.getHttpServer())
      .get('/dependents/dep-a-1/document')
      .set('Cookie', authProf.cookieHeader)
      .expect(403);
  });

  it('allows ADMIN, PRESIDENT, and EDITOR to review & download private documents, and locks approved records from member edits', async () => {
    const authUser = makeAuthCookies('user-a');
    const authProf = makeAuthCookies('professional-1');
    const authEditor = makeAuthCookies('editor-1');
    const authPresident = makeAuthCookies('president-1');
    const authAdmin = makeAuthCookies('admin-1');

    // Non-reviewers blocked from review queue & decision
    await request(app.getHttpServer())
      .get('/dependents/review')
      .set('Cookie', authUser.cookieHeader)
      .expect(403);

    await request(app.getHttpServer())
      .patch('/dependents/dep-a-1/review')
      .set('Cookie', authProf.cookieHeader)
      .set('X-CSRF-Token', authProf.csrf)
      .send({ decision: 'APROVADO' })
      .expect(403);

    // Owner and Reviewers can download private document with secure headers
    for (const viewer of [authUser, authEditor, authPresident, authAdmin]) {
      const docRes = await request(app.getHttpServer())
        .get('/dependents/dep-a-1/document')
        .set('Cookie', viewer.cookieHeader)
        .expect(200);

      expect(docRes.headers['x-content-type-options']).toBe('nosniff');
      expect(docRes.headers['content-disposition']).toContain('attachment');
      expect(docRes.headers['content-security-policy']).toBe(
        "default-src 'none'; sandbox",
      );
      expect(docRes.headers['cache-control']).toBe('private, no-store');
    }

    // Reject requires reviewNotes >= 5 chars
    await request(app.getHttpServer())
      .patch('/dependents/dep-a-1/review')
      .set('Cookie', authEditor.cookieHeader)
      .set('X-CSRF-Token', authEditor.csrf)
      .send({ decision: 'REJEITADO', reviewNotes: 'nao' })
      .expect(400);

    // EDITOR rejects -> member fixes and resubmits -> becomes PENDENTE again
    const rejectRes = await request(app.getHttpServer())
      .patch('/dependents/dep-a-1/review')
      .set('Cookie', authEditor.cookieHeader)
      .set('X-CSRF-Token', authEditor.csrf)
      .send({
        decision: 'REJEITADO',
        reviewNotes: 'Documento ilegível, envie novamente com foco.',
      })
      .expect(200);
    expect(rejectRes.body.status).toBe('REJEITADO');
    expect(rejectRes.body.active).toBe(false);

    const resubmitRes = await request(app.getHttpServer())
      .patch('/dependents/me/dep-a-1')
      .set('Cookie', authUser.cookieHeader)
      .set('X-CSRF-Token', authUser.csrf)
      .send({ documentDataUrl: VALID_PDF_DATA_URL })
      .expect(200);
    expect(resubmitRes.body.status).toBe('PENDENTE');
    expect(resubmitRes.body.reviewNotes).toBeNull();

    // PRESIDENT approves -> activates dependent and locks member edit
    const approveRes = await request(app.getHttpServer())
      .patch('/dependents/dep-a-1/review')
      .set('Cookie', authPresident.cookieHeader)
      .set('X-CSRF-Token', authPresident.csrf)
      .send({ decision: 'APROVADO' })
      .expect(200);
    expect(approveRes.body.status).toBe('APROVADO');
    expect(approveRes.body.active).toBe(true);
    expect(approveRes.body.reviewedById).toBe('president-1');

    // Member can no longer directly edit an approved dependent (403)
    await request(app.getHttpServer())
      .patch('/dependents/me/dep-a-1')
      .set('Cookie', authUser.cookieHeader)
      .set('X-CSRF-Token', authUser.csrf)
      .send({ name: 'Tentativa Pós-Aprovação' })
      .expect(403);

    // ADMIN can delete
    await request(app.getHttpServer())
      .delete('/dependents/dep-a-1')
      .set('Cookie', authAdmin.cookieHeader)
      .set('X-CSRF-Token', authAdmin.csrf)
      .expect(200);
  });
});
