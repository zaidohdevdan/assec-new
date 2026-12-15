import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DependentRelationship } from '@prisma/client';
import {
  createDependentSchema,
  isValidCpf,
  normalizeCpf,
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

describe('DependentsService & DTO Validation', () => {
  const VALID_CPF = makeValidCpf('123456789');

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
  };
  let service: DependentsService;

  beforeEach(() => {
    prisma = {
      dependent: {
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ id: 'user-a' }),
      },
    };
    service = new DependentsService(prisma as never);
  });

  it('validates official Brazilian CPF checksums and rejects repeated digits', () => {
    expect(isValidCpf(VALID_CPF)).toBe(true);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('123.456.789-00')).toBe(false);
    expect(normalizeCpf('123.456.789-00')).toBe('12345678900');
  });

  it('rejects future birth dates, impossible years, and strips injected userId', () => {
    const futureYear = new Date().getUTCFullYear() + 2;
    expect(() =>
      createDependentSchema.parse({
        name: 'Teste Futuro',
        relationship: DependentRelationship.FILHO,
        birthDate: `${futureYear}-01-01`,
      }),
    ).toThrow();

    expect(() =>
      createDependentSchema.parse({
        name: 'Ano Muito Antigo',
        relationship: DependentRelationship.PAI,
        birthDate: '1850-05-01',
      }),
    ).toThrow();

    const parsed = createDependentSchema.parse({
      name: '  Maria Silva  ',
      relationship: DependentRelationship.CONJUGE,
      birthDate: '1992-07-15',
      cpf: `${VALID_CPF.slice(0, 3)}.${VALID_CPF.slice(3, 6)}.${VALID_CPF.slice(6, 9)}-${VALID_CPF.slice(9)}`,
      userId: 'victim-user-id',
      id: 'forced-id',
    });

    expect(parsed).not.toHaveProperty('userId');
    expect(parsed).not.toHaveProperty('id');
    expect(parsed.name).toBe('Maria Silva');
    expect(parsed.cpf).toBe(VALID_CPF);
  });

  it('enforces MAX_DEPENDENTS_PER_USER limit', async () => {
    prisma.dependent.count.mockResolvedValue(MAX_DEPENDENTS_PER_USER);

    await expect(
      service.createForUser('user-a', {
        name: 'Dependente Extra',
        relationship: DependentRelationship.FILHO,
        birthDate: new Date('2018-01-01T00:00:00Z'),
        cpf: null,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate CPF for the same associate', async () => {
    prisma.dependent.findFirst.mockResolvedValue({ id: 'dep-existing' });

    await expect(
      service.createForUser('user-a', {
        name: 'Dependente Duplicado',
        relationship: DependentRelationship.FILHA,
        birthDate: new Date('2015-03-10T00:00:00Z'),
        cpf: VALID_CPF,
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

    expect(prisma.dependent.findFirst).toHaveBeenCalledWith({
      where: { id: 'dep-of-user-a', userId: 'user-b' },
    });

    await expect(
      service.removeForUser('user-b', 'dep-of-user-a'),
    ).rejects.toThrow(NotFoundException);
  });

  it('queries only non-PII fields for public card validation', async () => {
    prisma.dependent.findMany.mockResolvedValue([
      { name: 'Ana Paula', relationship: DependentRelationship.CONJUGE },
    ]);

    const res = await service.findPublicByUserId('user-a');

    expect(prisma.dependent.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-a', active: true },
      orderBy: { createdAt: 'asc' },
      select: { name: true, relationship: true },
    });
    expect(res).toEqual([
      { name: 'Ana Paula', relationship: DependentRelationship.CONJUGE },
    ]);
  });
});
