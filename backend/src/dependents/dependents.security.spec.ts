import { INestApplication } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { DependentRelationship, Role, UserStatus } from '@prisma/client';
import request from 'supertest';
import type { App } from 'supertest/types';
import { evictAccountCache } from '../auth/account-cache';
import { AuthGuard } from '../auth/auth.guard';
import { CsrfGuard } from '../auth/csrf.guard';
import { RolesGuard } from '../auth/roles.guard';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { DependentsController } from './dependents.controller';
import { makeValidCpf } from './dependents.service.spec';
import { DependentsService } from './dependents.service';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const cookieParser = require('cookie-parser') as typeof import('cookie-parser');

interface InMemoryDependent {
  id: string;
  userId: string;
  name: string;
  relationship: DependentRelationship;
  birthDate: Date;
  cpf: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

describe('DependentsController Security Flow (Auth, CSRF, IDOR, Mass Assignment, RBAC)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let storedDependents: InMemoryDependent[];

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
    'president-1': {
      id: 'president-1',
      email: 'pres@assecce.com.br',
      role: Role.PRESIDENT,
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
      email: 'susp@assecce.com.br',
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
    storedDependents = [
      {
        id: 'dep-a-1',
        userId: 'user-a',
        name: 'Dependente de A',
        relationship: DependentRelationship.CONJUGE,
        birthDate: new Date('1990-01-10T00:00:00Z'),
        cpf: makeValidCpf('111222333'),
        active: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        updatedAt: new Date('2026-01-01T00:00:00Z'),
      },
    ];

    const prismaMock = {
      user: {
        findUnique: jest.fn(({ where }: { where: { id: string } }) =>
          Promise.resolve(accounts[where.id] ? { id: where.id } : null),
        ),
      },
      dependent: {
        findMany: jest.fn(({ where }: { where: { userId: string } }) =>
          Promise.resolve(
            storedDependents.filter((d) => d.userId === where.userId),
          ),
        ),
        count: jest.fn(({ where }: { where: { userId: string } }) =>
          Promise.resolve(
            storedDependents.filter((d) => d.userId === where.userId).length,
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
            return Promise.resolve(storedDependents[idx]);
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
    await app.close();
  });

  it('rejects unauthenticated requests across all /dependents/me endpoints', async () => {
    await request(app.getHttpServer()).get('/dependents/me').expect(401);

    await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', 'assec_csrf=tok')
      .set('X-CSRF-Token', 'tok')
      .send({
        name: 'Anon',
        relationship: 'FILHO',
        birthDate: '2018-01-01',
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
      })
      .expect(403);

    await request(app.getHttpServer())
      .delete('/dependents/me/dep-a-1')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', 'mismatched')
      .expect(403);
  });

  it('rejects suspended users and revoked JWT tokenVersion', async () => {
    const suspended = makeAuthCookies('suspended-1');
    await request(app.getHttpServer())
      .get('/dependents/me')
      .set('Cookie', suspended.cookieHeader)
      .expect(401);

    const revoked = makeAuthCookies('user-a', 'csrf-secret', 0);
    await request(app.getHttpServer())
      .get('/dependents/me')
      .set('Cookie', revoked.cookieHeader)
      .expect(401);
  });

  it('prevents cross-user IDOR: User B cannot read, edit or delete User A dependents', async () => {
    const authB = makeAuthCookies('user-b');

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

    // Ensure User A's dependent stayed untouched
    expect(storedDependents[0].name).toBe('Dependente de A');
  });

  it('prevents Mass Assignment of userId on POST /dependents/me', async () => {
    const authA = makeAuthCookies('user-a');

    const res = await request(app.getHttpServer())
      .post('/dependents/me')
      .set('Cookie', authA.cookieHeader)
      .set('X-CSRF-Token', authA.csrf)
      .send({
        userId: 'user-b',
        id: 'custom-injected-id',
        name: 'Filho Legítimo de A',
        relationship: 'FILHO',
        birthDate: '2016-05-20',
      })
      .expect(201);

    expect(res.body.userId).toBe('user-a');
    expect(res.body.id).not.toBe('custom-injected-id');
  });

  it('enforces Admin/President RBAC on administrative dependent routes', async () => {
    const authUser = makeAuthCookies('user-a');
    const authPresident = makeAuthCookies('president-1');
    const authAdmin = makeAuthCookies('admin-1');

    // Regular member blocked on admin routes
    await request(app.getHttpServer())
      .get('/dependents/user/user-a')
      .set('Cookie', authUser.cookieHeader)
      .expect(403);

    await request(app.getHttpServer())
      .delete('/dependents/dep-a-1')
      .set('Cookie', authUser.cookieHeader)
      .set('X-CSRF-Token', authUser.csrf)
      .expect(403);

    // PRESIDENT can view user's dependents, cannot mutate/delete
    const presList = await request(app.getHttpServer())
      .get('/dependents/user/user-a')
      .set('Cookie', authPresident.cookieHeader)
      .expect(200);
    expect(presList.body).toHaveLength(1);

    await request(app.getHttpServer())
      .delete('/dependents/dep-a-1')
      .set('Cookie', authPresident.cookieHeader)
      .set('X-CSRF-Token', authPresident.csrf)
      .expect(403);

    // ADMIN can delete
    await request(app.getHttpServer())
      .delete('/dependents/dep-a-1')
      .set('Cookie', authAdmin.cookieHeader)
      .set('X-CSRF-Token', authAdmin.csrf)
      .expect(200);
    expect(storedDependents).toHaveLength(0);
  });
});
