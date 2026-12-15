import { Test, TestingModule } from '@nestjs/testing';
import { SchedulesService } from './schedules.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '@prisma/client';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';

describe('SchedulesService', () => {
  let service: SchedulesService;
  let prisma: any;
  let notifications: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(),
      schedule: {
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      scheduleSlot: {
        updateMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
      },
    };

    notifications = {
      create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulesService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get<SchedulesService>(SchedulesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create schedule in future slot inside atomic transaction with professional snapshot', async () => {
      const mockSlot = {
        id: 'slot-1',
        date: '2099-09-10',
        time: '10:00',
        professionalId: 'prof-1',
        professional: {
          id: 'prof-1',
          name: 'Dr. Roberto Santos',
          email: 'roberto@assec.com.br',
          specialty: 'Fisioterapia',
        },
      };

      const mockSchedule = {
        id: 'sched-1',
        title: 'Primeira Consulta',
        userId: 'user-1',
        slotId: 'slot-1',
        professionalId: 'prof-1',
        professionalName: 'Dr. Roberto Santos',
        professionalEmail: 'roberto@assec.com.br',
        type: 'Fisioterapia',
        date: '2099-09-10',
        time: '10:00',
        info: null,
        status: 'Agendado',
        cancelledBy: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 'user-1', name: 'Associado Teste', email: 'a@b.com' },
        slot: { professional: mockSlot.professional },
      };

      const scheduleCreate = jest.fn().mockResolvedValue(mockSchedule);
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          scheduleSlot: {
            findUnique: jest.fn().mockResolvedValue(mockSlot),
            updateMany: jest.fn().mockResolvedValue({ count: 1 }),
          },
          schedule: {
            findFirst: jest.fn().mockResolvedValue(null),
            create: scheduleCreate,
          },
        };
        return callback(tx);
      });

      const result = await service.create({
        userId: 'user-1',
        slotId: 'slot-1',
        title: 'Primeira Consulta',
      });

      expect(scheduleCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            professionalId: 'prof-1',
            professionalName: 'Dr. Roberto Santos',
            professionalEmail: 'roberto@assec.com.br',
          }),
        }),
      );
      expect(result.status).toBe('Agendado');
      expect(result.canCancel).toBe(true);
      expect(notifications.create).toHaveBeenCalled();
    });

    it('should reject booking an expired past slot with BadRequestException', async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          scheduleSlot: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'slot-past',
              date: '2020-01-01',
              time: '08:00',
              professionalId: 'prof-1',
              professional: {
                id: 'prof-1',
                name: 'Dr. Roberto',
                email: 'r@assec.com.br',
                specialty: 'Fisioterapia',
              },
            }),
          },
        };
        return callback(tx);
      });

      await expect(
        service.create({
          userId: 'user-1',
          slotId: 'slot-past',
          title: 'Primeira Consulta',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject booking when user already has an active appointment at the same date and time', async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          scheduleSlot: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'slot-1',
              date: '2099-09-10',
              time: '10:00',
              professionalId: 'prof-1',
              professional: {
                id: 'prof-1',
                name: 'Dr. Roberto',
                email: 'r@assec.com.br',
                specialty: 'Fisioterapia',
              },
            }),
          },
          schedule: {
            findFirst: jest.fn().mockResolvedValue({ id: 'existing-sched' }),
          },
        };
        return callback(tx);
      });

      await expect(
        service.create({
          userId: 'user-1',
          slotId: 'slot-1',
          title: 'Primeira Consulta',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException if slot is already booked (count = 0)', async () => {
      prisma.$transaction.mockImplementation(async (callback: any) => {
        const tx = {
          scheduleSlot: {
            findUnique: jest.fn().mockResolvedValue({
              id: 'slot-1',
              date: '2099-09-10',
              time: '10:00',
              professionalId: 'prof-1',
              professional: {
                id: 'prof-1',
                name: 'Dr. Roberto',
                email: 'r@assec.com.br',
                specialty: 'Fisioterapia',
              },
            }),
            updateMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          schedule: {
            findFirst: jest.fn().mockResolvedValue(null),
          },
        };
        return callback(tx);
      });

      await expect(
        service.create({
          userId: 'user-1',
          slotId: 'slot-1',
          title: 'Primeira Consulta',
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('findByUser & findByUserPaginated', () => {
    const sampleSchedules = [
      {
        id: 'past-1',
        userId: 'user-1',
        slotId: 's1',
        professionalId: 'p1',
        professionalName: 'Dr. Roberto Santos',
        professionalEmail: 'r@assec.com.br',
        type: 'Fisioterapia',
        title: 'Primeira Consulta',
        date: '2020-05-10',
        time: '08:00',
        info: 'dor lombar',
        status: 'Agendado',
        cancelledBy: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'future-1',
        userId: 'user-1',
        slotId: 's2',
        professionalId: 'p2',
        professionalName: 'Dra. Ana Paula',
        professionalEmail: 'a@assec.com.br',
        type: 'Psicologia',
        title: 'Acompanhamento',
        date: '2099-06-10',
        time: '14:00',
        info: null,
        status: 'Agendado',
        cancelledBy: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'cancel-1',
        userId: 'user-1',
        slotId: null,
        professionalId: 'p1',
        professionalName: 'Dr. Roberto Santos',
        professionalEmail: 'r@assec.com.br',
        type: 'Fisioterapia',
        title: 'Retorno',
        date: '2099-07-01',
        time: '09:00',
        info: null,
        status: 'Cancelado',
        cancelledBy: 'USER',
        cancelledAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];

    it('should mark past Agendado schedules as Expirado and order future first', async () => {
      prisma.schedule.findMany.mockResolvedValue(sampleSchedules);

      const result = await service.findByUser('user-1');

      expect(result[0].id).toBe('future-1');
      expect(result[0].status).toBe('Agendado');
      expect(result[0].canCancel).toBe(true);

      const expired = result.find((s) => s.id === 'past-1');
      expect(expired?.status).toBe('Expirado');
      expect(expired?.isExpired).toBe(true);
      expect(expired?.canCancel).toBe(false);
    });

    it('should paginate, summarize counts, and filter by status/search', async () => {
      prisma.schedule.findMany.mockResolvedValue(sampleSchedules);

      const res = await service.findByUserPaginated('user-1', {
        page: 1,
        limit: 1,
        status: 'Expirado',
        search: 'roberto',
      });

      expect(res.summary).toEqual({
        total: 3,
        upcoming: 1,
        completed: 0,
        expired: 1,
        cancelled: 1,
        noShow: 0,
      });
      expect(res.meta).toEqual({
        page: 1,
        limit: 1,
        total: 1,
        totalPages: 1,
      });
      expect(res.items[0].id).toBe('past-1');
    });
  });

  describe('findOne (IDOR protection)', () => {
    const ownedSchedule = {
      id: 'sched-1',
      userId: 'user-1',
      slotId: 'slot-1',
      professionalId: 'prof-1',
      professionalName: 'Dr. Roberto',
      professionalEmail: 'r@assec.com.br',
      type: 'Fisioterapia',
      title: 'Consulta',
      date: '2099-09-10',
      time: '10:00',
      info: null,
      status: 'Agendado',
      cancelledBy: null,
      cancelledAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      slot: { professionalId: 'prof-1' },
    };

    it('should block unrelated user from reading someone else schedule (IDOR)', async () => {
      prisma.schedule.findUnique.mockResolvedValue(ownedSchedule);

      await expect(
        service.findOne('sched-1', { sub: 'attacker-user', role: Role.USER }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow owner, assigned professional, or ADMIN', async () => {
      prisma.schedule.findUnique.mockResolvedValue(ownedSchedule);

      await expect(
        service.findOne('sched-1', { sub: 'user-1', role: Role.USER }),
      ).resolves.toMatchObject({ id: 'sched-1' });
      await expect(
        service.findOne('sched-1', { sub: 'prof-1', role: Role.PROFESSIONAL }),
      ).resolves.toMatchObject({ id: 'sched-1' });
      await expect(
        service.findOne('sched-1', { sub: 'admin-1', role: Role.ADMIN }),
      ).resolves.toMatchObject({ id: 'sched-1' });
    });
  });

  describe('update (cancellation & P2002 prevention)', () => {
    it('should disconnect slotId and reopen future slot on cancellation', async () => {
      const mockSchedule = {
        id: 'sched-1',
        userId: 'user-1',
        slotId: 'slot-1',
        professionalId: 'prof-1',
        professionalName: 'Dr. Roberto',
        professionalEmail: 'r@assec.com.br',
        type: 'Jurídico',
        title: 'Consulta',
        date: '2099-09-10',
        time: '10:00',
        info: null,
        status: 'Agendado',
        cancelledBy: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 'user-1', name: 'Associado Teste', email: 'a@b.com' },
        slot: {
          id: 'slot-1',
          date: '2099-09-10',
          time: '10:00',
          professionalId: 'prof-1',
          professional: {
            id: 'prof-1',
            name: 'Dr. Roberto',
            email: 'r@assec.com.br',
            specialty: 'Jurídico',
          },
        },
      };

      prisma.schedule.findUnique.mockResolvedValue(mockSchedule);
      const txScheduleUpdate = jest.fn().mockResolvedValue({
        ...mockSchedule,
        slotId: null,
        status: 'Cancelado',
        cancelledBy: 'USER',
        cancelledAt: new Date(),
      });
      const txSlotUpdate = jest.fn().mockResolvedValue({
        id: 'slot-1',
        status: 'Disponível',
      });

      prisma.$transaction.mockImplementation(async (cb: any) =>
        cb({
          schedule: { update: txScheduleUpdate },
          scheduleSlot: { update: txSlotUpdate },
        }),
      );

      const result = await service.update('sched-1', 'user-1', {
        status: 'Cancelado',
      });

      expect(result.status).toBe('Cancelado');
      expect(result.canCancel).toBe(false);
      expect(txScheduleUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'sched-1' },
          data: expect.objectContaining({
            status: 'Cancelado',
            cancelledBy: 'USER',
            slot: { disconnect: true },
          }),
        }),
      );
      expect(txSlotUpdate).toHaveBeenCalledWith({
        where: { id: 'slot-1' },
        data: { status: 'Disponível' },
      });
      expect(notifications.create).toHaveBeenCalled();
    });

    it('should reject cancelling an expired appointment', async () => {
      prisma.schedule.findUnique.mockResolvedValue({
        id: 'sched-past',
        userId: 'user-1',
        slotId: 'slot-past',
        date: '2020-01-10',
        time: '08:00',
        status: 'Agendado',
        user: { id: 'user-1', name: 'Associado' },
        slot: {
          date: '2020-01-10',
          time: '08:00',
          professionalId: 'prof-1',
          professional: { name: 'Dr.', email: 'd@a.com', specialty: 'Geral' },
        },
      });

      await expect(
        service.update('sched-past', 'user-1', { status: 'Cancelado' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject duplicate cancellation', async () => {
      prisma.schedule.findUnique.mockResolvedValue({
        id: 'sched-1',
        userId: 'user-1',
        date: '2099-09-10',
        time: '10:00',
        status: 'Cancelado',
      });

      await expect(
        service.update('sched-1', 'user-1', { status: 'Cancelado' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw ForbiddenException if user does not own schedule', async () => {
      prisma.schedule.findUnique.mockResolvedValue({
        id: 'sched-1',
        userId: 'user-other',
      });

      await expect(
        service.update('sched-1', 'user-1', { status: 'Cancelado' }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('updateAttendance', () => {
    it('should allow assigned professional to mark Realizado', async () => {
      const mockSchedule = {
        id: 'sched-1',
        userId: 'user-1',
        slotId: 'slot-1',
        professionalId: 'prof-1',
        professionalName: 'Dr. Roberto',
        professionalEmail: 'r@assec.com.br',
        type: 'Fisioterapia',
        title: 'Consulta',
        date: '2026-08-05',
        time: '08:00',
        info: null,
        status: 'Agendado',
        cancelledBy: null,
        cancelledAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        slot: { professionalId: 'prof-1' },
      };

      prisma.schedule.findUnique.mockResolvedValue(mockSchedule);
      prisma.schedule.update.mockResolvedValue({
        ...mockSchedule,
        status: 'Realizado',
      });

      const res = await service.updateAttendance(
        'sched-1',
        { sub: 'prof-1', role: Role.PROFESSIONAL },
        'Realizado',
      );

      expect(res.status).toBe('Realizado');
      expect(res.canCancel).toBe(false);
      expect(notifications.create).toHaveBeenCalled();
    });

    it('should block unrelated professional from marking attendance', async () => {
      prisma.schedule.findUnique.mockResolvedValue({
        id: 'sched-1',
        userId: 'user-1',
        professionalId: 'prof-1',
        status: 'Agendado',
        slot: { professionalId: 'prof-1' },
      });

      await expect(
        service.updateAttendance(
          'sched-1',
          { sub: 'other-prof', role: Role.PROFESSIONAL },
          'Realizado',
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
