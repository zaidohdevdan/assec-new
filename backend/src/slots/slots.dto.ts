import { z } from 'zod';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]?\d|2[0-3]):[0-5]\d$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export const slotItemSchema = z
  .object({
    date: z
      .string({ message: 'A data é obrigatória.' })
      .trim()
      .refine(isValidCalendarDate, {
        message: 'Data inválida. Use o formato YYYY-MM-DD.',
      }),
    time: z
      .string({ message: 'O horário é obrigatório.' })
      .trim()
      .regex(TIME_REGEX, 'Horário inválido. Use o formato HH:MM.'),
  })
  .strict();

export type SlotItemDto = z.infer<typeof slotItemSchema>;

export const createSlotsSchema = z.union([
  z
    .object({
      slots: z
        .array(slotItemSchema)
        .min(1, 'Informe pelo menos um horário.')
        .max(50, 'Máximo de 50 horários por lote.'),
    })
    .strict(),
  slotItemSchema,
]);

export type CreateSlotsDto = z.infer<typeof createSlotsSchema>;
