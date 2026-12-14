import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface SearchPageResult {
  title: string;
  description: string;
  href: string;
  category: string;
}

export interface SearchBenefitResult {
  id: string;
  title: string;
  description: string;
  tag: string;
  location: string | null;
}

export interface SearchNoticeResult {
  id: string;
  title: string;
  summary: string | null;
  type: string;
  createdAt: Date;
}

export interface GlobalSearchResponse {
  query: string;
  pages: SearchPageResult[];
  benefits: SearchBenefitResult[];
  notices: SearchNoticeResult[];
  total: number;
}

interface IndexedPage extends SearchPageResult {
  keywords: string[];
}

const PUBLIC_PAGES_INDEX: IndexedPage[] = [
  {
    title: 'Início',
    description: 'Página principal da ASSEC Ceará e atuação institucional.',
    href: '/',
    category: 'Navegação',
    keywords: ['home', 'principal', 'assec', 'ceara', 'pmce', 'pcce', 'cbmce'],
  },
  {
    title: 'Sobre a ASSEC',
    description: 'História, diretoria, estatuto e transparência da Associação.',
    href: '/sobre',
    category: 'Institucional',
    keywords: [
      'quem somos',
      'diretoria',
      'estatuto',
      'missao',
      'ata',
      'balanco',
      'transparencia',
    ],
  },
  {
    title: 'Benefícios e Convênios',
    description:
      'Saúde, odontologia, lazer, educação e descontos para associados.',
    href: '/beneficios',
    category: 'Vantagens',
    keywords: [
      'convenio',
      'desconto',
      'saude',
      'lazer',
      'pousada',
      'educacao',
      'faculdade',
    ],
  },
  {
    title: 'Notícias e Avisos',
    description:
      'Boletins oficiais, conquistas da categoria e comunicados gerais.',
    href: '/noticias',
    category: 'Informativo',
    keywords: ['comunicado', 'edital', 'assembleia', 'jornal', 'boletim'],
  },
  {
    title: 'Associe-se Online',
    description:
      'Faça sua pré-associação online em 1 minuto ou baixe a ficha cadastral.',
    href: '/associe-se',
    category: 'Filiação',
    keywords: [
      'cadastro',
      'filiacao',
      'ficha',
      'membro',
      'inscricao',
      'socios',
    ],
  },
  {
    title: 'Plantão Jurídico 24h',
    description: 'Defesa em PAD, sindicância, inquérito policial e flagrantes.',
    href: '/#assessoria-juridica',
    category: 'Serviço',
    keywords: [
      'advogado',
      'juridico',
      'pad',
      'ipm',
      'sindicancia',
      'cgd',
      'emergencia',
    ],
  },
  {
    title: 'Validar Carteira Digital',
    description:
      'Autentique a carteira funcional digital da ASSEC via código ou QR Code.',
    href: '/validar-carteira',
    category: 'Serviço',
    keywords: ['carteirinha', 'qr code', 'validacao', 'autenticidade', 'cpf'],
  },
  {
    title: 'Área do Associado / Login',
    description:
      'Acesse sua carteira funcional, agendamentos e serviços exclusivos.',
    href: '/login',
    category: 'Portal',
    keywords: ['entrar', 'portal', 'conta', 'senha', 'agendamento'],
  },
  {
    title: 'Fale Conosco',
    description:
      'Entre em contato com a equipe da ASSEC por formulário, telefone ou sede.',
    href: '/contato',
    category: 'Atendimento',
    keywords: ['telefone', 'endereco', 'email', 'whatsapp', 'duvida', 'sede'],
  },
  {
    title: 'Declaração de Acessibilidade',
    description:
      'Recursos de acessibilidade, conformidade WCAG 2.2 AA e VLibras.',
    href: '/acessibilidade',
    category: 'Acessibilidade',
    keywords: ['wcag', 'libras', 'vlibras', 'leitor de tela', 'atalhos'],
  },
  {
    title: 'Política de Privacidade',
    description: 'Tratamento de dados pessoais em conformidade com a LGPD.',
    href: '/politica-de-privacidade',
    category: 'Legal',
    keywords: ['lgpd', 'dados', 'cookies', 'privacidade', 'termos'],
  },
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async search(
    rawQuery: string = '',
    rawLimit: number = 5,
  ): Promise<GlobalSearchResponse> {
    const query = rawQuery.trim().slice(0, 100);
    const limit = Math.min(Math.max(Math.trunc(rawLimit) || 5, 1), 10);

    if (query.length < 2) {
      return {
        query,
        pages: [],
        benefits: [],
        notices: [],
        total: 0,
      };
    }

    const normalizedQuery = normalizeText(query);
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);

    const pages: SearchPageResult[] = PUBLIC_PAGES_INDEX.filter((page) => {
      const haystack = normalizeText(
        [page.title, page.description, page.category, ...page.keywords].join(
          ' ',
        ),
      );
      return terms.every((term) => haystack.includes(term));
    })
      .slice(0, limit)
      .map(({ title, description, href, category }) => ({
        title,
        description,
        href,
        category,
      }));

    const [benefits, notices] = await Promise.all([
      this.prisma.benefit.findMany({
        where: {
          active: true,
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { description: { contains: query, mode: 'insensitive' } },
            { tag: { contains: query, mode: 'insensitive' } },
            { location: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          description: true,
          tag: true,
          location: true,
        },
        orderBy: { title: 'asc' },
        take: limit,
      }),
      this.prisma.notice.findMany({
        where: {
          active: true,
          OR: [
            { title: { contains: query, mode: 'insensitive' } },
            { summary: { contains: query, mode: 'insensitive' } },
            { type: { contains: query, mode: 'insensitive' } },
          ],
        },
        select: {
          id: true,
          title: true,
          summary: true,
          type: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
      }),
    ]);

    return {
      query,
      pages,
      benefits,
      notices,
      total: pages.length + benefits.length + notices.length,
    };
  }
}
