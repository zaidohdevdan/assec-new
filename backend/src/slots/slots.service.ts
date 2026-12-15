import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  getFortalezaNow,
  isSchedulePast,
  normalizeTime,
} from '../common/utils/schedule-time.util';

@Injectable()
export class SlotsService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
  ) {}

  async create(professionalId: string, data: { date: string; time: string }) {
    const normalizedTime = normalizeTime(data.time);

    if (isSchedulePast(data.date, normalizedTime)) {
      throw new BadRequestException(
        'Não é possível criar vagas em datas ou horários que já passaram.',
      );
    }

    const existing = await this.prisma.scheduleSlot.findFirst({
      where: {
        professionalId,
        date: data.date,
        time: { in: Array.from(new Set([data.time, normalizedTime])) },
      },
    });

    if (existing) {
      throw new ConflictException(
        'Já existe uma vaga cadastrada para esta data e horário.',
      );
    }

    return this.prisma.scheduleSlot.create({
      data: {
        date: data.date,
        time: normalizedTime,
        professional: { connect: { id: professionalId } },
      },
    });
  }

  async createBatch(
    professionalId: string,
    slots: Array<{ date: string; time: string }>,
  ) {
    const dedupMap = new Map<string, { date: string; time: string }>();
    for (const s of slots) {
      const normalizedTime = normalizeTime(s.time);
      if (isSchedulePast(s.date, normalizedTime)) {
        throw new BadRequestException(
          `Não é possível criar vagas em datas ou horários que já passaram (${s.date.split('-').reverse().join('/')} às ${normalizedTime}).`,
        );
      }
      dedupMap.set(`${s.date}|${normalizedTime}`, {
        date: s.date,
        time: normalizedTime,
      });
    }

    const deduped = Array.from(dedupMap.values());
    const uniqueDates = Array.from(new Set(deduped.map((s) => s.date)));

    const existingSlots = await this.prisma.scheduleSlot.findMany({
      where: {
        professionalId,
        date: { in: uniqueDates },
      },
      select: {
        date: true,
        time: true,
      },
    });

    const existingKeys = new Set(
      existingSlots.map((s) => `${s.date}|${normalizeTime(s.time)}`),
    );

    const newSlots = deduped.filter(
      (s) => !existingKeys.has(`${s.date}|${s.time}`),
    );

    if (newSlots.length === 0) {
      throw new ConflictException(
        'Todos os horários informados já estão cadastrados para esta data.',
      );
    }

    const result = await this.prisma.scheduleSlot.createMany({
      data: newSlots.map((s) => ({
        professionalId,
        date: s.date,
        time: s.time,
        status: 'Disponível',
      })),
    });

    return {
      count: result.count,
      skippedDuplicates: deduped.length - newSlots.length,
    };
  }

  async findAll(filters: { type?: string; professionalId?: string }) {
    if (filters.type) {
      const now = getFortalezaNow();
      // Find available future slots in America/Fortaleza (including filtering out today's past hours)
      const slots = await this.prisma.scheduleSlot.findMany({
        where: {
          status: 'Disponível',
          date: {
            gte: now.date,
          },
          professional: {
            specialty: filters.type,
          },
        },
        include: {
          professional: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: [{ date: 'asc' }, { time: 'asc' }],
      });

      return slots.filter((s) => !isSchedulePast(s.date, s.time));
    }

    if (filters.professionalId) {
      const slots = await this.prisma.scheduleSlot.findMany({
        where: {
          professionalId: filters.professionalId,
        },
        include: {
          schedule: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  matricula: true,
                },
              },
            },
          },
        },
        orderBy: [{ date: 'asc' }, { time: 'asc' }],
      });

      const mapped = slots.map((s) => {
        const past = isSchedulePast(s.date, s.time);

        if (
          s.schedule?.status === 'Realizado' ||
          s.schedule?.status === 'Concluído'
        ) {
          return { ...s, status: 'Realizado', isPast: past };
        }
        if (s.schedule?.status === 'Não compareceu') {
          return { ...s, status: 'Não compareceu', isPast: past };
        }
        if (past) {
          if (s.status === 'Disponível' || s.status === 'Reservado') {
            return { ...s, status: 'Expirado', isPast: true };
          }
        }
        return { ...s, isPast: past };
      });

      // Future active slots first (ascending), followed by past/closed ones (descending)
      return mapped.sort((a, b) => {
        const aFuture =
          !a.isPast &&
          a.status !== 'Realizado' &&
          a.status !== 'Não compareceu';
        const bFuture =
          !b.isPast &&
          b.status !== 'Realizado' &&
          b.status !== 'Não compareceu';
        if (aFuture !== bFuture) return aFuture ? -1 : 1;

        const timeA = normalizeTime(a.time);
        const timeB = normalizeTime(b.time);
        if (aFuture) {
          if (a.date !== b.date) return a.date.localeCompare(b.date);
          return timeA.localeCompare(timeB);
        }
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return timeB.localeCompare(timeA);
      });
    }

    return [];
  }

  async findOne(id: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id },
      include: { schedule: true },
    });
    if (!slot) {
      throw new NotFoundException('Vaga não encontrada.');
    }
    return slot;
  }

  async update(id: string, professionalId: string, data: { status: string }) {
    const slot = await this.findOne(id);
    if (slot.professionalId !== professionalId) {
      throw new ForbiddenException('Acesso negado.');
    }

    if (data.status === 'Cancelado' && slot.schedule) {
      await this.prisma.schedule.update({
        where: { id: slot.schedule.id },
        data: {
          status: 'Cancelado',
          cancelledBy: 'PROFESSIONAL',
          cancelledAt: new Date(),
          slot: { disconnect: true },
        },
      });
    }

    return this.prisma.scheduleSlot.update({
      where: { id },
      data,
    });
  }

  async remove(id: string, professionalId: string) {
    const slot = await this.prisma.scheduleSlot.findUnique({
      where: { id },
      include: {
        professional: {
          select: {
            id: true,
            name: true,
            email: true,
            specialty: true,
          },
        },
        schedule: {
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    if (!slot) {
      throw new NotFoundException('Vaga não encontrada.');
    }

    if (slot.professionalId !== professionalId) {
      throw new ForbiddenException('Acesso negado.');
    }

    if (slot.schedule && isSchedulePast(slot.date, slot.time)) {
      throw new BadRequestException(
        'Não é possível revogar uma vaga reservada cujo horário já passou.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      if (slot.schedule) {
        await tx.schedule.update({
          where: { id: slot.schedule.id },
          data: {
            status: 'Cancelado',
            cancelledBy: 'PROFESSIONAL',
            cancelledAt: new Date(),
            professionalId: slot.professionalId,
            professionalName: slot.professional.name,
            professionalEmail: slot.professional.email,
            slot: { disconnect: true },
          },
        });
      }

      await tx.scheduleSlot.delete({
        where: { id },
      });
    });

    if (slot.schedule) {
      const formattedDate = slot.date.split('-').reverse().join('/');
      await this.notifications
        .create(
          slot.schedule.userId,
          'Agendamento Cancelado pelo Profissional',
          `O atendimento de ${slot.professional.specialty || 'Serviços'} com ${slot.professional.name} do dia ${formattedDate} às ${normalizeTime(slot.time)} foi cancelado pelo profissional.`,
        )
        .catch(() => null);
    }

    return { deleted: true, id };
  }
}
