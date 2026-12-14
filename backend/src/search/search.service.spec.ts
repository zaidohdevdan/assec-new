import { Test, TestingModule } from '@nestjs/testing';
import { SearchService } from './search.service';
import { PrismaService } from '../prisma/prisma.service';

describe('SearchService', () => {
  let service: SearchService;
  let prisma: {
    benefit: { findMany: jest.Mock };
    notice: { findMany: jest.Mock };
  };

  beforeEach(async () => {
    prisma = {
      benefit: { findMany: jest.fn().mockResolvedValue([]) },
      notice: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [SearchService, { provide: PrismaService, useValue: prisma }],
    }).compile();

    service = module.get<SearchService>(SearchService);
  });

  it('returns empty results without querying Prisma for queries shorter than 2 characters', async () => {
    const res = await service.search('a');
    expect(res).toEqual({
      query: 'a',
      pages: [],
      benefits: [],
      notices: [],
      total: 0,
    });
    expect(prisma.benefit.findMany).not.toHaveBeenCalled();
    expect(prisma.notice.findMany).not.toHaveBeenCalled();
  });

  it('finds pages, benefits and notices ignoring accents and non-matching rows', async () => {
    prisma.benefit.findMany.mockResolvedValue([
      {
        id: 'b-1',
        title: 'Assistência Jurídica 24h',
        description: 'Acompanhamento em delegacias',
        tag: 'Jurídico',
        location: null,
      },
      {
        id: 'b-2',
        title: 'Convênio Odontológico',
        description: 'Descontos em consultas',
        tag: 'Saúde',
        location: 'Fortaleza',
      },
    ]);
    prisma.notice.findMany.mockResolvedValue([
      {
        id: 'n-1',
        title: 'Atendimento Jurídico Ampliado',
        summary: 'Novos plantões no interior',
        type: 'Jurídico',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
      {
        id: 'n-2',
        title: 'Torneio de Futebol',
        summary: 'Inscrições abertas',
        type: 'Lazer',
        createdAt: new Date('2026-12-02T10:00:00Z'),
      },
    ]);

    const res = await service.search('juridico', 5);

    expect(res.pages.some((p) => p.href === '/#assessoria-juridica')).toBe(
      true,
    );
    expect(res.benefits).toHaveLength(1);
    expect(res.benefits[0].id).toBe('b-1');
    expect(res.notices).toHaveLength(1);
    expect(res.notices[0].id).toBe('n-1');
    expect(res.total).toBe(res.pages.length + 2);
  });

  it('clamps limit to 10 maximum per section', async () => {
    prisma.benefit.findMany.mockResolvedValue(
      Array.from({ length: 12 }, (_, idx) => ({
        id: `b-${idx}`,
        title: `Clínica Saúde ${idx}`,
        description: 'Atendimento médico',
        tag: 'Saúde',
        location: null,
      })),
    );
    prisma.notice.findMany.mockResolvedValue(
      Array.from({ length: 12 }, (_, idx) => ({
        id: `n-${idx}`,
        title: `Notícia de Saúde ${idx}`,
        summary: 'Novidade para associados',
        type: 'Saúde',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      })),
    );

    const res = await service.search('saude', 999);

    expect(prisma.benefit.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true } }),
    );
    expect(prisma.notice.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { active: true } }),
    );
    expect(res.benefits).toHaveLength(10);
    expect(res.notices).toHaveLength(10);
  });
});
