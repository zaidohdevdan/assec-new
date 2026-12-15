import { z } from 'zod';

export const createScheduleSchema = z
  .object({
    slotId: z.string().uuid('ID de vaga inválido.'),
    title: z
      .string({ message: 'Informe a finalidade do agendamento.' })
      .trim()
      .min(2, 'A finalidade deve ter pelo menos 2 caracteres.')
      .max(120, 'A finalidade deve ter no máximo 120 caracteres.'),
    info: z
      .string()
      .trim()
      .max(1000, 'As observações devem ter no máximo 1000 caracteres.')
      .optional(),
  })
  .strict();

export type CreateScheduleDto = z.infer<typeof createScheduleSchema>;

export const updateScheduleSchema = z
  .object({
    status: z.literal('Cancelado').optional(),
    info: z
      .string()
      .trim()
      .max(1000, 'As observações devem ter no máximo 1000 caracteres.')
      .optional(),
  })
  .strict();

export type UpdateScheduleDto = z.infer<typeof updateScheduleSchema>;

export const updateAttendanceSchema = z
  .object({
    status: z.enum(['Realizado', 'Não compareceu'], {
      message: 'Status de atendimento inválido.',
    }),
  })
  .strict();

export type UpdateAttendanceDto = z.infer<typeof updateAttendanceSchema>;

export const listSchedulesQuerySchema = z.object({
  paginated: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z.string().trim().max(40).optional(),
  type: z.string().trim().max(80).optional(),
  search: z.string().trim().max(100).optional(),
});

export type ListSchedulesQueryDto = z.infer<typeof listSchedulesQuerySchema>;
