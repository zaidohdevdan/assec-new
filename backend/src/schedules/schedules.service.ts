import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from '../push/push.service';
import { MailService } from '../mail/mail.service';
import { ConfigService } from '@nestjs/config';
import {
  buildScheduleIcsContent,
  compareSchedulesForDisplay,
  isSchedulePast,
  normalizeTime,
  resolveScheduleEffectiveStatus,
} from '../common/utils/schedule-time.util';
import type { ListSchedulesQueryDto, UpdateScheduleDto } from './schedules.dto';

interface ScheduleWithRelations {
  id: string;
  userId: string;
  slotId: string | null;
  professionalId: string | null;
  professionalName: string | null;
  professionalEmail: string | null;
  type: string;
  title: string;
  date: string;
  time: string;
  info: string | null;
  status: string;
  cancelledBy: string | null;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user?: {
    id: string;
    name: string;
    email: string;
    matricula?: string | null;
  } | null;
  slot?: {
    id?: string;
    professionalId?: string;
    date?: string;
    time?: string;
    status?: string;
    professional?: {
      id: string;
      name: string;
      email: string;
      specialty?: string | null;
    } | null;
  } | null;
}

@Injectable()
export class SchedulesService {
  constructor(
    private prisma: PrismaService,
    private notifications: NotificationsService,
    @Optional() private readonly pushService?: PushService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  private enrichSchedule<T extends ScheduleWithRelations>(schedule: T) {
    const effective = resolveScheduleEffectiveStatus({
      status: schedule.status,
      date: schedule.date,
      time: schedule.time,
    });

    const professionalId =
      schedule.professionalId ?? schedule.slot?.professional?.id ?? null;
    const professionalName =
      schedule.professionalName ?? schedule.slot?.professional?.name ?? null;
    const professionalEmail =
      schedule.professionalEmail ?? schedule.slot?.professional?.email ?? null;

    return {
      ...schedule,
      status: effective.status,
      rawStatus: schedule.status,
      isExpired: effective.isExpired,
      canCancel: effective.canCancel,
      professionalId,
      professionalName,
      professionalEmail,
      cancelledBy: schedule.cancelledBy ?? null,
      cancelledAt: schedule.cancelledAt ?? null,
    };
  }

  async create(data: {
    userId: string;
    slotId: string;
    title: string;
    info?: string;
  }) {
    const { userId, slotId, title, info } = data;

    // Interactive transaction prevents race conditions / double bookings
    const result = await this.prisma.$transaction(async (tx) => {
      const slot = await tx.scheduleSlot.findUnique({
        where: { id: slotId },
        include: {
          professional: {
            select: {
              id: true,
              name: true,
              email: true,
              specialty: true,
            },
          },
        },
      });

      if (!slot) {
        throw new NotFoundException('Vaga não encontrada.');
      }

      if (isSchedulePast(slot.date, slot.time)) {
        throw new BadRequestException(
          'Este horário já expirou e não pode mais ser agendado.',
        );
      }

      const normalizedTime = normalizeTime(slot.time);
      const timeVariants = Array.from(new Set([slot.time, normalizedTime]));

      const conflictingSchedule = await tx.schedule.findFirst({
        where: {
          userId,
          date: slot.date,
          time: { in: timeVariants },
          status: { in: ['Agendado', 'Confirmado'] },
        },
      });

      if (conflictingSchedule) {
        throw new ConflictException(
          'Você já possui um agendamento ativo neste mesmo dia e horário.',
        );
      }

      // Atomic conditional update — only succeeds if the slot is STILL 'Disponível'
      const updatedSlot = await tx.scheduleSlot.updateMany({
        where: {
          id: slotId,
          status: 'Disponível',
        },
        data: {
          status: 'Reservado',
        },
      });

      if (updatedSlot.count === 0) {
        throw new ConflictException(
          'Esta vaga já foi reservada por outro associado ou não está mais disponível.',
        );
      }

      const schedule = await tx.schedule.create({
        data: {
          title: title.trim(),
          info: info?.trim() ? info.trim() : null,
          date: slot.date,
          time: normalizedTime,
          type: slot.professional.specialty || 'Geral',
          professionalId: slot.professionalId,
          professionalName: slot.professional.name,
          professionalEmail: slot.professional.email,
          user: { connect: { id: userId } },
          slot: { connect: { id: slotId } },
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              matricula: true,
            },
          },
          slot: {
            include: {
              professional: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  specialty: true,
                },
              },
            },
          },
        },
      });

      return { schedule, slot };
    });

    const formattedDate = result.slot.date.split('-').reverse().join('/');
    const normalizedTime = normalizeTime(result.slot.time);
    const specialtyLabel = result.slot.professional.specialty || 'Serviços';

    // Notify professional
    await this.notifications
      .create(
        result.slot.professionalId,
        'Novo Agendamento Confirmado',
        `O associado ${result.schedule.user.name} agendou um atendimento de ${specialtyLabel} para o dia ${formattedDate} às ${normalizedTime}.`,
      )
      .catch(() => null);

    await this.pushService
      ?.sendToUser(result.slot.professionalId, {
        title: 'Novo Agendamento Confirmado',
        body: `${result.schedule.user.name} agendou para ${formattedDate} às ${normalizedTime}.`,
        url: '/portal/agenda',
      })
      .catch(() => null);

    // Notify associate (confirmation + .ics calendar invite via email + push)
    await this.notifications
      .create(
        userId,
        'Agendamento Confirmado',
        `Seu atendimento de ${specialtyLabel} (${result.schedule.title}) com ${result.slot.professional.name} foi confirmado para ${formattedDate} às ${normalizedTime}.`,
      )
      .catch(() => null);

    await this.pushService
      ?.sendToUser(userId, {
        title: 'Agendamento Confirmado',
        body: `${specialtyLabel} em ${formattedDate} às ${normalizedTime}. Você receberá lembretes 24h e 1h antes.`,
        url: '/portal/agendamentos',
      })
      .catch(() => null);

    if (result.schedule.user.email) {
      const frontendUrl =
        this.configService?.get<string>('FRONTEND_URL')?.trim() ||
        'https://assecce.com.br';
      const portalUrl = `${frontendUrl.replace(/\/+$/, '')}/portal/agendamentos`;
      const icsContent = buildScheduleIcsContent({
        id: result.schedule.id,
        title: result.schedule.title,
        type: result.schedule.type,
        date: result.schedule.date,
        time: normalizedTime,
        professionalName: result.slot.professional.name,
        info: result.schedule.info,
      });

      await this.mailService
        ?.sendScheduleNotificationEmail({
          kind: 'CONFIRMATION',
          associateName: result.schedule.user.name,
          associateEmail: result.schedule.user.email,
          scheduleId: result.schedule.id,
          type: result.schedule.type,
          title: result.schedule.title,
          dateFormatted: formattedDate,
          time: normalizedTime,
          professionalName: result.slot.professional.name,
          portalUrl,
          icsContent,
        })
        .catch(() => null);
    }

    return this.enrichSchedule(result.schedule);
  }

  async findByUser(userId: string) {
    const schedules = await this.prisma.schedule.findMany({
      where: { userId },
      include: {
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
      },
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    });

    return schedules
      .map((schedule) => this.enrichSchedule(schedule))
      .sort(compareSchedulesForDisplay);
  }

  async findByUserPaginated(userId: string, query: ListSchedulesQueryDto) {
    const allSchedules = await this.findByUser(userId);

    const summary = {
      total: allSchedules.length,
      upcoming: allSchedules.filter(
        (s) => s.status === 'Agendado' || s.status === 'Confirmado',
      ).length,
      completed: allSchedules.filter(
        (s) => s.status === 'Realizado' || s.status === 'Concluído',
      ).length,
      expired: allSchedules.filter((s) => s.status === 'Expirado').length,
      cancelled: allSchedules.filter((s) => s.status === 'Cancelado').length,
      noShow: allSchedules.filter((s) => s.status === 'Não compareceu').length,
    };

    const statusFilter =
      query.status && query.status !== 'Todos' ? query.status : undefined;
    const typeFilter =
      query.type && query.type !== 'Todos' && query.type !== 'Todas'
        ? query.type
        : undefined;
    const searchLower = query.search?.trim().toLowerCase() || '';

    const filtered = allSchedules.filter((schedule) => {
      if (statusFilter && schedule.status !== statusFilter) return false;
      if (typeFilter && schedule.type !== typeFilter) return false;

      if (searchLower) {
        const haystacks = [
          schedule.id,
          schedule.title,
          schedule.type,
          schedule.info ?? '',
          schedule.professionalName ?? '',
        ];
        const matches = haystacks.some((h) =>
          h.toLowerCase().includes(searchLower),
        );
        if (!matches) return false;
      }

      return true;
    });

    const total = filtered.length;
    const limit = query.limit ?? 10;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(Math.max(1, query.page ?? 1), totalPages);
    const start = (safePage - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      items,
      meta: {
        page: safePage,
        limit,
        total,
        totalPages,
      },
      summary,
    };
  }

  async findOne(id: string, requester: { sub: string; role: string }) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
          },
        },
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException('Agendamento não encontrado.');
    }

    const isOwner = schedule.userId === requester.sub;
    const isProfessional =
      schedule.professionalId === requester.sub ||
      schedule.slot?.professionalId === requester.sub;
    const isPrivileged =
      requester.role === Role.ADMIN || requester.role === Role.PRESIDENT;

    if (!isOwner && !isProfessional && !isPrivileged) {
      throw new ForbiddenException('Acesso negado.');
    }

    return this.enrichSchedule(schedule);
  }

  async update(id: string, userId: string, data: UpdateScheduleDto) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException('Agendamento não encontrado.');
    }

    if (schedule.userId !== userId) {
      throw new ForbiddenException('Acesso negado.');
    }

    const effective = resolveScheduleEffectiveStatus({
      status: schedule.status,
      date: schedule.date,
      time: schedule.time,
    });

    if (data.status === 'Cancelado') {
      if (schedule.status === 'Cancelado') {
        throw new BadRequestException('Este agendamento já foi cancelado.');
      }

      if (
        schedule.status === 'Realizado' ||
        schedule.status === 'Concluído' ||
        schedule.status === 'Não compareceu'
      ) {
        throw new BadRequestException(
          'Não é possível cancelar um atendimento já encerrado.',
        );
      }

      if (effective.isExpired) {
        throw new BadRequestException(
          'Não é possível cancelar um agendamento cuja data/horário já expirou.',
        );
      }

      const professionalId =
        schedule.professionalId ?? schedule.slot?.professionalId ?? null;
      const professionalName =
        schedule.professionalName ?? schedule.slot?.professional?.name ?? null;
      const professionalEmail =
        schedule.professionalEmail ??
        schedule.slot?.professional?.email ??
        null;
      const professionalSpecialty =
        schedule.slot?.professional?.specialty || schedule.type || 'Serviços';

      const updated = await this.prisma.$transaction(async (tx) => {
        const saved = await tx.schedule.update({
          where: { id },
          data: {
            status: 'Cancelado',
            cancelledBy: 'USER',
            cancelledAt: new Date(),
            professionalId,
            professionalName,
            professionalEmail,
            ...(data.info !== undefined
              ? { info: data.info.trim() || null }
              : {}),
            ...(schedule.slotId ? { slot: { disconnect: true } } : {}),
          },
          include: {
            slot: {
              include: {
                professional: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    specialty: true,
                  },
                },
              },
            },
          },
        });

        // Reopen slot only if it still exists and has not expired
        if (
          schedule.slotId &&
          schedule.slot &&
          !isSchedulePast(schedule.slot.date, schedule.slot.time)
        ) {
          await tx.scheduleSlot.update({
            where: { id: schedule.slotId },
            data: { status: 'Disponível' },
          });
        }

        return saved;
      });

      if (professionalId) {
        const formattedDate = schedule.date.split('-').reverse().join('/');
        await this.notifications
          .create(
            professionalId,
            'Agendamento Cancelado pelo Associado',
            `O associado ${schedule.user.name} cancelou o agendamento de ${professionalSpecialty} do dia ${formattedDate} às ${normalizeTime(schedule.time)}.`,
          )
          .catch(() => null);
      }

      return this.enrichSchedule(updated);
    }

    if (data.info !== undefined) {
      if (!effective.canCancel) {
        throw new BadRequestException(
          'Não é possível editar um agendamento cancelado ou encerrado.',
        );
      }

      const updated = await this.prisma.schedule.update({
        where: { id },
        data: { info: data.info.trim() || null },
        include: {
          slot: {
            include: {
              professional: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  specialty: true,
                },
              },
            },
          },
        },
      });

      return this.enrichSchedule(updated);
    }

    return this.enrichSchedule(schedule);
  }

  async updateAttendance(
    id: string,
    requester: { sub: string; role: string },
    status: 'Realizado' | 'Não compareceu',
  ) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
          },
        },
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException('Agendamento não encontrado.');
    }

    const isResponsibleProfessional =
      schedule.professionalId === requester.sub ||
      schedule.slot?.professionalId === requester.sub;
    const isAdmin = requester.role === Role.ADMIN;

    if (!isResponsibleProfessional && !isAdmin) {
      throw new ForbiddenException('Acesso negado.');
    }

    if (schedule.status === 'Cancelado') {
      throw new BadRequestException(
        'Não é possível registrar comparecimento em um agendamento cancelado.',
      );
    }

    const updated = await this.prisma.schedule.update({
      where: { id },
      data: { status },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
          },
        },
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
      },
    });

    const formattedDate = schedule.date.split('-').reverse().join('/');
    const msg =
      status === 'Realizado'
        ? `Seu atendimento de ${schedule.type} do dia ${formattedDate} às ${normalizeTime(schedule.time)} foi marcado como realizado.`
        : `Seu atendimento de ${schedule.type} do dia ${formattedDate} às ${normalizeTime(schedule.time)} foi registrado como não comparecimento.`;

    await this.notifications
      .create(schedule.userId, `Status do Atendimento: ${status}`, msg)
      .catch(() => null);

    return this.enrichSchedule(updated);
  }

  async remove(id: string, userId: string) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
      include: {
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException('Agendamento não encontrado.');
    }

    if (schedule.userId !== userId) {
      throw new ForbiddenException('Acesso negado.');
    }

    const effective = resolveScheduleEffectiveStatus({
      status: schedule.status,
      date: schedule.date,
      time: schedule.time,
    });

    if (schedule.status !== 'Cancelado' && !effective.canCancel) {
      throw new BadRequestException(
        'Não é possível excluir um atendimento já realizado ou expirado.',
      );
    }

    const professionalId =
      schedule.professionalId ?? schedule.slot?.professionalId ?? null;

    await this.prisma.$transaction(async (tx) => {
      if (
        schedule.slotId &&
        schedule.slot &&
        !isSchedulePast(schedule.slot.date, schedule.slot.time)
      ) {
        await tx.scheduleSlot.update({
          where: { id: schedule.slotId },
          data: { status: 'Disponível' },
        });
      }

      await tx.schedule.delete({ where: { id } });
    });

    if (professionalId && schedule.status !== 'Cancelado') {
      const formattedDate = schedule.date.split('-').reverse().join('/');
      await this.notifications
        .create(
          professionalId,
          'Agendamento Cancelado (Excluído)',
          `O agendamento de ${schedule.user.name} para o dia ${formattedDate} às ${normalizeTime(schedule.time)} foi excluído.`,
        )
        .catch(() => null);
    }

    return { deleted: true, id };
  }

  async findAll() {
    const schedules = await this.prisma.schedule.findMany({
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
          },
        },
        slot: {
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                email: true,
                specialty: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return schedules
      .map((schedule) => this.enrichSchedule(schedule))
      .sort(compareSchedulesForDisplay);
  }
}
