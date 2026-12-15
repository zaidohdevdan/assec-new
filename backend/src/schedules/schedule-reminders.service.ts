import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from '../push/push.service';
import { MailService } from '../mail/mail.service';
import {
  buildScheduleIcsContent,
  getFortalezaNow,
  normalizeTime,
  parseFortalezaDateTimeToUtc,
} from '../common/utils/schedule-time.util';

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const STARTUP_DELAY_MS = 15 * 1000; // 15 seconds

@Injectable()
export class ScheduleRemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScheduleRemindersService.name);
  private intervalTimer: NodeJS.Timeout | null = null;
  private startupTimer: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly pushService?: PushService,
    @Optional() private readonly mailService?: MailService,
    @Optional() private readonly configService?: ConfigService,
  ) {}

  onModuleInit() {
    // Avoid background timers during Jest unit/e2e test runs
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) {
      return;
    }

    this.startupTimer = setTimeout(() => {
      this.processDueReminders().catch((err) => {
        this.logger.error('Initial reminder check failed', err);
      });
    }, STARTUP_DELAY_MS);
    this.startupTimer.unref();

    this.intervalTimer = setInterval(() => {
      this.processDueReminders().catch((err) => {
        this.logger.error('Periodic reminder check failed', err);
      });
    }, CHECK_INTERVAL_MS);
    this.intervalTimer.unref();
  }

  onModuleDestroy() {
    if (this.startupTimer) {
      clearTimeout(this.startupTimer);
      this.startupTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
  }

  async processDueReminders(
    referenceDate: Date = new Date(),
  ): Promise<{ sent24h: number; sent1h: number }> {
    if (this.isProcessing) {
      return { sent24h: 0, sent1h: 0 };
    }

    this.isProcessing = true;
    let sent24h = 0;
    let sent1h = 0;

    try {
      const yesterday = new Date(referenceDate.getTime() - 24 * 60 * 60 * 1000);
      const minDate = getFortalezaNow(yesterday).date;

      const candidates = await this.prisma.schedule.findMany({
        where: {
          status: { in: ['Agendado', 'Confirmado'] },
          date: { gte: minDate },
          OR: [{ reminder24hSentAt: null }, { reminder1hSentAt: null }],
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          slot: {
            include: {
              professional: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });

      const nowMs = referenceDate.getTime();
      const frontendUrl =
        this.configService?.get<string>('FRONTEND_URL')?.trim() ||
        'https://assecce.com.br';
      const portalUrl = `${frontendUrl.replace(/\/+$/, '')}/portal/agendamentos`;

      for (const schedule of candidates) {
        const appointmentUtc = parseFortalezaDateTimeToUtc(
          schedule.date,
          schedule.time,
        );
        if (!appointmentUtc) continue;

        const diffHours = (appointmentUtc.getTime() - nowMs) / 3_600_000;
        if (diffHours <= 0) continue;

        const formattedDate = schedule.date.split('-').reverse().join('/');
        const normalizedTime = normalizeTime(schedule.time);
        const professionalName =
          schedule.professionalName ??
          schedule.slot?.professional?.name ??
          'Profissional ASSEC';

        // 1-hour reminder window (0h < diff <= 1.25h)
        if (diffHours <= 1.25 && !schedule.reminder1hSentAt) {
          const claimed = await this.prisma.schedule.updateMany({
            where: {
              id: schedule.id,
              status: { in: ['Agendado', 'Confirmado'] },
              reminder1hSentAt: null,
            },
            data: {
              reminder1hSentAt: referenceDate,
              ...(schedule.reminder24hSentAt
                ? {}
                : { reminder24hSentAt: referenceDate }),
            },
          });

          if (claimed.count === 1) {
            await this.dispatchReminder({
              kind: 'REMINDER_1H',
              schedule,
              formattedDate,
              normalizedTime,
              professionalName,
              portalUrl,
            });
            sent1h++;
          }
          continue;
        }

        // 24-hour reminder window (1.25h < diff <= 24.5h)
        if (diffHours <= 24.5 && !schedule.reminder24hSentAt) {
          const claimed = await this.prisma.schedule.updateMany({
            where: {
              id: schedule.id,
              status: { in: ['Agendado', 'Confirmado'] },
              reminder24hSentAt: null,
            },
            data: {
              reminder24hSentAt: referenceDate,
            },
          });

          if (claimed.count === 1) {
            await this.dispatchReminder({
              kind: 'REMINDER_24H',
              schedule,
              formattedDate,
              normalizedTime,
              professionalName,
              portalUrl,
            });
            sent24h++;
          }
        }
      }

      return { sent24h, sent1h };
    } finally {
      this.isProcessing = false;
    }
  }

  private async dispatchReminder(params: {
    kind: 'REMINDER_24H' | 'REMINDER_1H';
    schedule: {
      id: string;
      userId: string;
      type: string;
      title: string;
      date: string;
      time: string;
      info: string | null;
      user?: { id: string; name: string; email: string } | null;
    };
    formattedDate: string;
    normalizedTime: string;
    professionalName: string;
    portalUrl: string;
  }) {
    const {
      kind,
      schedule,
      formattedDate,
      normalizedTime,
      professionalName,
      portalUrl,
    } = params;

    const title =
      kind === 'REMINDER_1H'
        ? `Atendimento em 1 hora (${normalizedTime})`
        : `Lembrete de Atendimento Amanhã (${formattedDate})`;

    const body =
      kind === 'REMINDER_1H'
        ? `Seu atendimento de ${schedule.type} (${schedule.title}) com ${professionalName} começa hoje às ${normalizedTime}.`
        : `Seu atendimento de ${schedule.type} (${schedule.title}) com ${professionalName} está marcado para amanhã (${formattedDate}) às ${normalizedTime}.`;

    await this.notifications
      .create(schedule.userId, title, body)
      .catch(() => null);

    await this.pushService
      ?.sendToUser(schedule.userId, {
        title,
        body,
        url: '/portal/agendamentos',
      })
      .catch(() => null);

    if (schedule.user?.email) {
      const icsContent = buildScheduleIcsContent({
        id: schedule.id,
        title: schedule.title,
        type: schedule.type,
        date: schedule.date,
        time: normalizedTime,
        professionalName,
        info: schedule.info,
      });

      await this.mailService
        ?.sendScheduleNotificationEmail({
          kind,
          associateName: schedule.user.name,
          associateEmail: schedule.user.email,
          scheduleId: schedule.id,
          type: schedule.type,
          title: schedule.title,
          dateFormatted: formattedDate,
          time: normalizedTime,
          professionalName,
          portalUrl,
          icsContent,
        })
        .catch(() => null);
    }
  }
}
