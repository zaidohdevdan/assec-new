import { Test, TestingModule } from '@nestjs/testing';
import { SlotsService } from './slots.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { getFortalezaNow } from '../common/utils/schedule-time.util';

describe('SlotsService', () => {
  let service: SlotsService;
  let prisma: any;
  let notifications: any;

  beforeEach(async () => {
    prisma = {
      $transaction: jest.fn(),
      scheduleSlot: {
        create: jest.fn(),
        createMany: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      schedule: {
        update: jest.fn(),
      },
    };

    notifications = {
      create: jest.fn().mockResolvedValue({ id: 'notif-1' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SlotsService,
        { provide: PrismaService, useValue: prisma },
        { provide: NotificationsService, useValue: notifications },
      ],
    }).compile();

    service = module.get<SlotsService>(SlotsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll with type filter', () => {
    it('should exclude already-passed hours of today in Fortaleza timezone', async () => {
      const now = getFortalezaNow();
      const mockSlots = [
        {
          id: 'today-past',
          date: now.date,
          time: '00:00',
          status: 'Disponível',
        },
        {
          id: 'future-slot',
          date: '2099-09-10',
          time: '10:00',
          status: 'Disponível',
        },
      ];
      prisma.scheduleSlot.findMany.mockResolvedValue(mockSlots);

      const result = await service.findAll({ type: 'Assistência Jurídica' });

      expect(result.map((s) => s.id)).toEqual(['future-slot']);
      expect(prisma.scheduleSlot.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            status: 'Disponível',
            date: { gte: now.date },
            professional: { specialty: 'Assistência Jurídica' },
          }),
        }),
      );
    });
  });

  describe('findAll with professionalId filter', () => {
    it('should map past slots to Expirado unless schedule is marked Realizado or Não compareceu', async () => {
      const mockSlots = [
        {
          id: 'past-available',
          date: '2020-01-01',
          time: '09:00',
          status: 'Disponível',
          schedule: null,
        },
        {
          id: 'past-reserved-unconfirmed',
          date: '2020-01-01',
          time: '10:00',
          status: 'Reservado',
          schedule: { id: 'sch-1', status: 'Agendado' },
        },
        {
          id: 'past-realizado',
          date: '2020-01-02',
          time: '10:00',
          status: 'Reservado',
          schedule: { id: 'sch-2', status: 'Realizado' },
        },
        {
          id: 'future-1',
          date: '2099-01-01',
          time: '10:00',
          status: 'Disponível',
          schedule: null,
        },
      ];
      prisma.scheduleSlot.findMany.mockResolvedValue(mockSlots);

      const result = await service.findAll({ professionalId: 'prof-1' });

      expect(result[0].id).toBe('future-1');
      expect(result[0].status).toBe('Disponível');

      const byId = Object.fromEntries(result.map((r) => [r.id, r]));
      expect(byId['past-available'].status).toBe('Expirado');
      expect(byId['past-reserved-unconfirmed'].status).toBe('Expirado');
      expect(byId['past-realizado'].status).toBe('Realizado');
    });
  });

  describe('createBatch', () => {
    it('should deduplicate times and create new future slots for professional', async () => {
      prisma.scheduleSlot.findMany.mockResolvedValue([]);
      prisma.scheduleSlot.createMany.mockResolvedValue({ count: 2 });

      const result = await service.createBatch('prof-1', [
        { date: '2099-09-10', time: '9:00' },
        { date: '2099-09-10', time: '09:00' },
        { date: '2099-09-10', time: '10:00' },
      ]);

      expect(prisma.scheduleSlot.createMany).toHaveBeenCalledWith({
        data: [
          {
            professionalId: 'prof-1',
            date: '2099-09-10',
            time: '09:00',
            status: 'Disponível',
          },
          {
            professionalId: 'prof-1',
            date: '2099-09-10',
            time: '10:00',
            status: 'Disponível',
          },
        ],
      });
      expect(result).toEqual({ count: 2, skippedDuplicates: 0 });
    });

    it('should reject creating slots in the past with BadRequestException', async () => {
      await expect(
        service.createBatch('prof-1', [{ date: '2020-01-01', time: '09:00' }]),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject when all slots already exist with ConflictException', async () => {
      prisma.scheduleSlot.findMany.mockResolvedValue([
        { date: '2099-09-10', time: '09:00' },
      ]);

      await expect(
        service.createBatch('prof-1', [{ date: '2099-09-10', time: '09:00' }]),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('should delete future slot, cancel schedule with PROFESSIONAL snapshot, and notify associate', async () => {
      const mockSlot = {
        id: 'slot-1',
        professionalId: 'prof-1',
        date: '2099-09-10',
        time: '09:00',
        professional: {
          id: 'prof-1',
          name: 'Dr. Marcos',
          email: 'm@assec.com.br',
          specialty: 'Jurídico',
        },
        schedule: {
          id: 'sched-1',
          userId: 'user-1',
          user: { id: 'user-1', name: 'Associado', email: 'a@b.com' },
        },
      };

      prisma.scheduleSlot.findUnique.mockResolvedValue(mockSlot);
      const txScheduleUpdate = jest.fn().mockResolvedValue({});
      const txSlotDelete = jest.fn().mockResolvedValue(mockSlot);
      prisma.$transaction.mockImplementation(async (cb: any) =>
        cb({
          schedule: { update: txScheduleUpdate },
          scheduleSlot: { delete: txSlotDelete },
        }),
      );

      await service.remove('slot-1', 'prof-1');

      expect(txScheduleUpdate).toHaveBeenCalledWith({
        where: { id: 'sched-1' },
        data: expect.objectContaining({
          status: 'Cancelado',
          cancelledBy: 'PROFESSIONAL',
          professionalId: 'prof-1',
          professionalName: 'Dr. Marcos',
          slot: { disconnect: true },
        }),
      });
      expect(notifications.create).toHaveBeenCalled();
      expect(txSlotDelete).toHaveBeenCalledWith({
        where: { id: 'slot-1' },
      });
    });

    it('should block revoking an expired booked slot', async () => {
      prisma.scheduleSlot.findUnique.mockResolvedValue({
        id: 'slot-past',
        professionalId: 'prof-1',
        date: '2020-01-01',
        time: '09:00',
        professional: { name: 'Dr. Marcos' },
        schedule: { id: 'sched-past', userId: 'user-1', user: { name: 'A' } },
      });

      await expect(service.remove('slot-past', 'prof-1')).rejects.toThrow(
        BadRequestException,
      );
    });
  });
});
