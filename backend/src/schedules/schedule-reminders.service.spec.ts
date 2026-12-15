import { Test, TestingModule } from '@nestjs/testing';
import { ScheduleRemindersService } from './schedule-reminders.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from '../push/push.service';
import { MailService } from '../mail/mail.service';
import { ConfigService } from '@nestjs/config';

describe('ScheduleRemindersService', () => {
  let service: ScheduleRemindersService;
  let prisma: any;
  let notifications: any;
  let pushService: any;
  let mailService: any;

  beforeEach(async () => {
    prisma = {
      schedule: {
        findMany: jest.fn(),
        updateMany: jest.fn(),
      },
    };
    notifications = {
      create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };
    pushService = {
      sendToUser: jest.fn().mockResolvedValue(undefined),
    };
    mailService = {
      sendScheduleNotificationEmail: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleRemindersService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
        { provide: PushService, useValue: pushService },
        { provide: MailService, useValue: mailService },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('https://assecce.com.br'),
          },
        },
      ],
    }).compile();

    service = module.get<ScheduleRemindersService>(ScheduleRemindersService);
  });

  it('should send 24h reminder via notification, push, and email with .ics', async () => {
    // Appointment: 2026-12-16 14:00 Fortaleza (-03:00) = 2026-12-16T17:00:00Z
    // Reference now: 2026-12-15T17:30:00Z (23.5h before)
    const refNow = new Date('2026-12-15T17:30:00Z');
    prisma.schedule.findMany.mockResolvedValue([
      {
        id: 'sched-24h',
        userId: 'user-1',
        type: 'Fisioterapia',
        title: 'Primeira Consulta',
        date: '2026-12-16',
        time: '14:00',
        info: 'Trazer exame',
        status: 'Agendado',
        professionalName: 'Dr. Roberto Santos',
        reminder24hSentAt: null,
        reminder1hSentAt: null,
        user: {
          id: 'user-1',
          name: 'Maria Silva',
          email: 'maria@assec.com.br',
        },
        slot: null,
      },
    ]);
    prisma.schedule.updateMany.mockResolvedValue({ count: 1 });

    const res = await service.processDueReminders(refNow);

    expect(res).toEqual({ sent24h: 1, sent1h: 0 });
    expect(notifications.create).toHaveBeenCalledWith(
      'user-1',
      expect.stringContaining('Amanhã'),
      expect.stringContaining('14:00'),
    );
    expect(pushService.sendToUser).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({ url: '/portal/agendamentos' }),
    );
    expect(mailService.sendScheduleNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'REMINDER_24H',
        associateEmail: 'maria@assec.com.br',
        icsContent: expect.stringContaining('BEGIN:VCALENDAR'),
      }),
    );
  });

  it('should send 1h reminder and avoid duplicate if claim count is 0', async () => {
    // Appointment: 2026-12-15 15:00 Fortaleza (-03:00) = 2026-12-15T18:00:00Z
    // Reference now: 2026-12-15T17:05:00Z (55m before)
    const refNow = new Date('2026-12-15T17:05:00Z');
    prisma.schedule.findMany.mockResolvedValue([
      {
        id: 'sched-1h',
        userId: 'user-1',
        type: 'Psicologia',
        title: 'Retorno',
        date: '2026-12-15',
        time: '15:00',
        info: null,
        status: 'Agendado',
        professionalName: 'Dra. Ana',
        reminder24hSentAt: null,
        reminder1hSentAt: null,
        user: {
          id: 'user-1',
          name: 'João',
          email: 'joao@assec.com.br',
        },
        slot: null,
      },
      {
        id: 'sched-already-claimed',
        userId: 'user-2',
        type: 'Psicologia',
        title: 'Retorno',
        date: '2026-12-15',
        time: '15:00',
        info: null,
        status: 'Agendado',
        professionalName: 'Dra. Ana',
        reminder24hSentAt: null,
        reminder1hSentAt: null,
        user: { id: 'user-2', name: 'Carlos', email: 'c@assec.com.br' },
        slot: null,
      },
    ]);
    prisma.schedule.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const res = await service.processDueReminders(refNow);

    expect(res).toEqual({ sent24h: 0, sent1h: 1 });
    expect(mailService.sendScheduleNotificationEmail).toHaveBeenCalledTimes(1);
    expect(mailService.sendScheduleNotificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'REMINDER_1H', scheduleId: 'sched-1h' }),
    );
  });

  it('should ignore past appointments', async () => {
    const refNow = new Date('2026-12-15T17:05:00Z');
    prisma.schedule.findMany.mockResolvedValue([
      {
        id: 'sched-past',
        userId: 'user-1',
        type: 'Fisioterapia',
        title: 'Consulta',
        date: '2026-12-15',
        time: '12:00',
        info: null,
        status: 'Agendado',
        professionalName: 'Dr. Roberto',
        reminder24hSentAt: null,
        reminder1hSentAt: null,
        user: { id: 'user-1', name: 'Maria', email: 'm@a.com' },
        slot: null,
      },
    ]);

    const res = await service.processDueReminders(refNow);

    expect(res).toEqual({ sent24h: 0, sent1h: 0 });
    expect(prisma.schedule.updateMany).not.toHaveBeenCalled();
  });
});
