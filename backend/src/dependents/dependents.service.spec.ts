import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DependentRelationship, DependentStatus } from '@prisma/client';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { StorageService } from '../storage/storage.service';
import { UploadThrottleService } from '../storage/upload-throttle.service';
import {
  createDependentSchema,
  isValidCpf,
  normalizeCpf,
  reviewDependentSchema,
  updateMyDependentSchema,
} from './dependents.dto';
import {
  DependentsService,
  MAX_DEPENDENTS_PER_USER,
} from './dependents.service';

export function makeValidCpf(base9: string): string {
  const digits = base9.replace(/\D/g, '').slice(0, 9).split('').map(Number);
  const calc = (arr: number[], factorStart: number) => {
    const sum = arr.reduce((acc, d, idx) => acc + d * (factorStart - idx), 0);
    const mod = (sum * 10) % 11;
    return mod >= 10 ? 0 : mod;
  };
  const d1 = calc(digits, 10);
  const d2 = calc([...digits, d1], 11);
  return [...digits, d1, d2].join('');
}

const VALID_PDF_DATA_URL = `data:application/pdf;base64,${Buffer.from('%PDF-1.7\n%MockDocument\n', 'ascii').toString('base64')}`;

describe('DependentsService & DTO Validation', () => {
  const VALID_CPF = makeValidCpf('123456789');

  let tempDir: string;
  let storage: StorageService;
  let throttle: UploadThrottleService;
  let prisma: {
    dependent: {
      findMany: jest.Mock;
      count: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    user: { findUnique: jest.Mock };
    notification: { create: jest.Mock };
  };
  let service: DependentsService;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'assec-dep-svc-'));
    process.env.UPLOAD_DIR = tempDir;
    storage = new StorageService();
    throttle = new UploadThrottleService();

    prisma = {
      dependent: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(({ data }) =>
          Promise.resolve({ id: 'dep-1', ...data }),
        ),
        update: jest.fn(({ where, data }) =>
          Promise.resolve({ id: where.id, userId: 'user-a', ...data }),
        ),
        delete: jest.fn(),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'user-a' }),
      },
      notification: {
        create: jest.fn().mockResolvedValue({}),
      },
    };
    service = new DependentsService(prisma as never, storage, throttle);
  });

  afterEach(async () => {
    delete process.env.UPLOAD_DIR;
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('validates official Brazilian CPF checksums and rejects repeated digits', () => {
    expect(isValidCpf(VALID_CPF)).toBe(true);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123.456.789-00')).toBe(false);
    expect(normalizeCpf('123.456.789-00')).toBe('12345678900');
  });

  it('requires supporting document, strips injected status/active/userId, and validates rejection notes', () => {
    expect(() =>
      createDependentSchema.parse({
        name: 'Sem Documento',
        relationship: DependentRelationship.FILHO,
        birthDate: '2018-01-01',
      }),
    ).toThrow();

    const parsed = createDependentSchema.parse({
      name: '  Maria Silva  ',
      relationship: DependentRelationship.CONJUGE,
      birthDate: '1992-07-15',
      cpf: `${VALID_CPF.slice(0, 3)}.${VALID_CPF.slice(3, 6)}.${VALID_CPF.slice(6, 9)}-${VALID_CPF.slice(9)}`,
      documentDataUrl: VALID_PDF_DATA_URL,
      userId: 'victim-user-id',
      status: 'APROVADO',
      active: true,
    });

    expect(parsed).not.toHaveProperty('userId');
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('active');
    expect(parsed.cpf).toBe(VALID_CPF);

    const parsedEdit = updateMyDependentSchema.parse({
      name: 'Novo Nome',
      status: 'APROVADO',
      active: true,
      reviewNotes: 'Auto aprovado',
    });
    expect(parsedEdit).not.toHaveProperty('status');
    expect(parsedEdit).not.toHaveProperty('active');
    expect(parsedEdit).not.toHaveProperty('reviewNotes');

    expect(() =>
      reviewDependentSchema.parse({
        decision: 'REJEITADO',
        reviewNotes: 'abc',
      }),
    ).toThrow();
    expect(() =>
      reviewDependentSchema.parse({ decision: 'APROVADO' }),
    ).not.toThrow();
  });

  it('creates dependents strictly as PENDENTE and active=false after saving private document', async () => {
    const created = await service.createForUser('user-a', {
      name: 'Maria Silva',
      relationship: DependentRelationship.CONJUGE,
      birthDate: new Date('1992-07-15T00:00:00Z'),
      cpf: VALID_CPF,
      documentDataUrl: VALID_PDF_DATA_URL,
    });

    expect(created.status).toBe(DependentStatus.PENDENTE);
    expect(created.active).toBe(false);
    expect(created.documentKey).toMatch(/^[0-9a-f-]{36}\.pdf$/);
  });

  it('blocks direct member edits once dependent is APROVADO', async () => {
    prisma.dependent.findFirst.mockResolvedValue({
      id: 'dep-approved',
      userId: 'user-a',
      status: DependentStatus.APROVADO,
      active: true,
    });

    await expect(
      service.updateForUser('user-a', 'dep-approved', {
        name: 'Troca Maliciosa',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('enforces MAX_DEPENDENTS_PER_USER limit and duplicate CPF check', async () => {
    prisma.dependent.count.mockResolvedValue(MAX_DEPENDENTS_PER_USER);

    await expect(
      service.createForUser('user-a', {
        name: 'Dependente Extra',
        relationship: DependentRelationship.FILHO,
        birthDate: new Date('2018-01-01T00:00:00Z'),
        cpf: null,
        documentDataUrl: VALID_PDF_DATA_URL,
      }),
    ).rejects.toThrow(BadRequestException);

    prisma.dependent.count.mockResolvedValue(1);
    prisma.dependent.findFirst.mockResolvedValue({ id: 'dep-existing' });
    await expect(
      service.createForUser('user-a', {
        name: 'Dependente Duplicado',
        relationship: DependentRelationship.FILHA,
        birthDate: new Date('2015-03-10T00:00:00Z'),
        cpf: VALID_CPF,
        documentDataUrl: VALID_PDF_DATA_URL,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('prevents cross-user IDOR on update and delete by scoping query to userId', async () => {
    prisma.dependent.findFirst.mockResolvedValue(null);

    await expect(
      service.updateForUser('user-b', 'dep-of-user-a', {
        name: 'Tentativa Invasão',
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      service.removeForUser('user-b', 'dep-of-user-a'),
    ).rejects.toThrow(NotFoundException);
  });

  it('queries only active AND APROVADO non-PII fields for public card validation', async () => {
    prisma.dependent.findMany.mockResolvedValue([
      { name: 'Ana Paula', relationship: DependentRelationship.CONJUGE },
    ]);

    const res = await service.findPublicByUserId('user-a');

    expect(prisma.dependent.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-a',
        active: true,
        status: DependentStatus.APROVADO,
      },
      orderBy: { createdAt: 'asc' },
      select: { name: true, relationship: true },
    });
    expect(res).toEqual([
      { name: 'Ana Paula', relationship: DependentRelationship.CONJUGE },
    ]);
  });
});
