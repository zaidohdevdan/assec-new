import { Test, TestingModule } from '@nestjs/testing';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      pageVisit: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany: jest.fn().mockResolvedValue([]),
      },
      preRegistration: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      contactMessage: {
        count: jest.fn().mockResolvedValue(0),
      },
      user: {
        count: jest.fn().mockResolvedValue(0),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<AnalyticsService>(AnalyticsService);
  });

  afterEach(async () => {
    await service.onModuleDestroy();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should ignore web crawlers / bots', () => {
    const result = service.recordVisit({
      path: '/noticias',
      userAgent:
        'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    });

    expect(result).toEqual({ ok: true, ignored: true });
  });

  it('should record visit and flush to database', async () => {
    const result = service.recordVisit({
      path: '/convenios',
      ip: '192.168.1.1',
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      userId: 'user-123',
    });

    expect(result).toEqual({ ok: true });

    await service.flushBuffer();

    expect(prisma.pageVisit.createMany).toHaveBeenCalledTimes(1);
    const callArgs = prisma.pageVisit.createMany.mock.calls[0][0];
    expect(callArgs.data).toHaveLength(1);
    expect(callArgs.data[0].path).toBe('/convenios');
    expect(callArgs.data[0].isLogged).toBe(true);
    expect(callArgs.data[0].userId).toBe('user-123');
    // Ensure raw IP is NOT stored (ipHash is SHA-256)
    expect(callArgs.data[0].ipHash).toBeDefined();
    expect(callArgs.data[0].ipHash).not.toContain('192.168.1.1');
  });

  it('should calculate stats for admin correctly', async () => {
    const mockVisits = [
      {
        path: '/noticias',
        isLogged: true,
        userId: 'user-1',
        ipHash: 'hash-a',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
        createdAt: new Date(),
      },
      {
        path: '/noticias',
        isLogged: false,
        userId: null,
        ipHash: 'hash-b',
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X)',
        createdAt: new Date(),
      },
      {
        path: '/convenios',
        isLogged: false,
        userId: null,
        ipHash: 'hash-c',
        userAgent: 'Mozilla/5.0 (Linux; Android 13)',
        createdAt: new Date(),
      },
    ];

    prisma.pageVisit.findMany.mockResolvedValue(mockVisits);

    const stats = await service.getStats('7d');

    expect(stats.totalVisits).toBe(3);
    expect(stats.loggedVisits).toBe(1);
    expect(stats.anonymousVisits).toBe(2);
    expect(stats.uniqueVisitorsEstimate).toBe(3);
    expect(stats.uniqueLoggedUsers).toBe(1);
    expect(stats.topPages[0].path).toBe('/noticias');
    expect(stats.topPages[0].total).toBe(2);
    expect(stats.deviceBreakdown.mobile).toBe(2);
    expect(stats.deviceBreakdown.desktop).toBe(1);
  });

  it('should compute 4-stage conversion funnel and campaign breakdown correctly', async () => {
    prisma.pageVisit.findMany.mockResolvedValue([
      { path: '/', sessionId: 'sess-1', ipHash: 'h1' },
      { path: '/associe-se', sessionId: 'sess-1', ipHash: 'h1' },
      { path: '/beneficios/ben-1', sessionId: 'sess-2', ipHash: 'h2' },
      { path: '/noticias', sessionId: 'sess-3', ipHash: 'h3' },
      { path: '/sobre', sessionId: 'sess-4', ipHash: 'h4' },
    ]);
    prisma.preRegistration.findMany.mockResolvedValue([
      {
        id: 'reg-1',
        status: 'CONVERTIDO',
        campaignId: 'camp-1',
        campaign: { name: 'Campanha PMCE', slug: 'pmce' },
      },
      {
        id: 'reg-2',
        status: 'PENDENTE',
        campaignId: 'camp-1',
        campaign: { name: 'Campanha PMCE', slug: 'pmce' },
      },
    ]);
    prisma.contactMessage.count.mockResolvedValue(2);
    prisma.user.count.mockResolvedValue(2);

    const funnel = await service.getConversionFunnel('30d');

    expect(funnel.stages).toHaveLength(4);
    expect(funnel.stages[0].count).toBe(4); // sess-1..4
    expect(funnel.stages[1].count).toBe(2); // sess-1 (/associe-se), sess-2 (/beneficios/ben-1)
    expect(funnel.stages[1].stepConversionRate).toBe(50);
    expect(funnel.stages[2].count).toBe(4); // 2 form + 2 campaign
    expect(funnel.stages[3].count).toBe(2); // max(2 users, 1 converted lead)
    expect(funnel.stages[3].overallConversionRate).toBe(50);
    expect(funnel.campaigns).toEqual([
      {
        id: 'camp-1',
        name: 'Campanha PMCE',
        slug: 'pmce',
        total: 2,
        converted: 1,
        conversionRate: 50,
      },
    ]);
  });
});
