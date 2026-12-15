import { DependentRelationship, DependentStatus } from '@prisma/client';
import { z } from 'zod';

export function normalizeCpf(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCpf(rawCpf: string): boolean {
  const digits = normalizeCpf(rawCpf);
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10 || remainder === 11) remainder = 0;
  return remainder === Number(digits[10]);
}

function parseIsoBirthDate(value: string): Date | null {
  const trimmed = value.trim();
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  let date: Date;

  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]);
    const day = Number(ymdMatch[3]);
    date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
  } else {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    date = new Date(
      Date.UTC(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth(),
        parsed.getUTCDate(),
        0,
        0,
        0,
        0,
      ),
    );
  }

  const minDate = new Date(Date.UTC(1900, 0, 1));
  const now = new Date();
  const todayUtcEnd = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
      23,
      59,
      59,
      999,
    ),
  );

  if (date < minDate || date > todayUtcEnd) {
    return null;
  }

  return date;
}

const nameSchema = z
  .string({ message: 'Nome do dependente é obrigatório.' })
  .trim()
  .min(2, 'O nome do dependente deve ter pelo menos 2 caracteres.')
  .max(120, 'O nome do dependente deve ter no máximo 120 caracteres.');

const relationshipSchema = z.nativeEnum(DependentRelationship, {
  message: 'Grau de parentesco inválido.',
});

const birthDateSchema = z
  .string({ message: 'Data de nascimento é obrigatória.' })
  .refine((val) => parseIsoBirthDate(val) !== null, {
    message:
      'Data de nascimento inválida. Informe uma data entre 1900-01-01 e hoje.',
  })
  .transform((val) => parseIsoBirthDate(val) as Date);

const optionalCpfSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const digits = normalizeCpf(val);
    return digits.length === 0 ? null : digits;
  })
  .refine((val) => val === undefined || val === null || isValidCpf(val), {
    message: 'CPF do dependente inválido.',
  });

// Member self-service create: REQUIRES supporting document; strips status/active/userId/review fields
export const createDependentSchema = z
  .object({
    name: nameSchema,
    relationship: relationshipSchema,
    birthDate: birthDateSchema,
    cpf: optionalCpfSchema.optional(),
    documentDataUrl: z
      .string({
        message: 'Envie o documento comprobatório (PDF, PNG, JPEG ou WebP).',
      })
      .trim()
      .min(1, 'Envie o documento comprobatório (PDF, PNG, JPEG ou WebP).'),
  })
  .strip();

// Member self-service edit/resubmit: NEVER allows setting status, active, or reviewNotes
export const updateMyDependentSchema = z
  .object({
    name: nameSchema.optional(),
    relationship: relationshipSchema.optional(),
    birthDate: birthDateSchema.optional(),
    cpf: optionalCpfSchema.optional(),
    documentDataUrl: z.string().trim().min(1).optional(),
  })
  .strip();

export const adminCreateDependentSchema = z
  .object({
    name: nameSchema,
    relationship: relationshipSchema,
    birthDate: birthDateSchema,
    cpf: optionalCpfSchema.optional(),
    documentDataUrl: z.string().trim().min(1).optional(),
    active: z.boolean().optional(),
  })
  .strip();

export const adminUpdateDependentSchema = z
  .object({
    name: nameSchema.optional(),
    relationship: relationshipSchema.optional(),
    birthDate: birthDateSchema.optional(),
    cpf: optionalCpfSchema.optional(),
    active: z.boolean().optional(),
    status: z.nativeEnum(DependentStatus).optional(),
    reviewNotes: z.string().trim().max(500).nullable().optional(),
  })
  .strip();

export const reviewDependentSchema = z
  .object({
    decision: z.enum(['APROVADO', 'REJEITADO'], {
      message: 'Decisão inválida. Escolha APROVADO ou REJEITADO.',
    }),
    reviewNotes: z
      .string()
      .trim()
      .max(500, 'A observação deve ter no máximo 500 caracteres.')
      .nullable()
      .optional(),
  })
  .strip()
  .superRefine((data, ctx) => {
    if (
      data.decision === 'REJEITADO' &&
      (!data.reviewNotes || data.reviewNotes.trim().length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reviewNotes'],
        message:
          'Informe o motivo da rejeição (mínimo de 5 caracteres) para orientar o associado.',
      });
    }
  });

export type CreateDependentDto = z.infer<typeof createDependentSchema>;
export type UpdateMyDependentDto = z.infer<typeof updateMyDependentSchema>;
export type AdminCreateDependentDto = z.infer<
  typeof adminCreateDependentSchema
>;
export type AdminUpdateDependentDto = z.infer<
  typeof adminUpdateDependentSchema
>;
export type ReviewDependentDto = z.infer<typeof reviewDependentSchema>;
