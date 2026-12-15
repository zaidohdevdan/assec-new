import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';
import { StorageService } from '../storage/storage.service';
import { CreateNoticeDto, UpdateNoticeDto } from './notices.dto';

@Injectable()
export class NoticesService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly pushService?: PushService,
  ) {}

  async create(dto: CreateNoticeDto) {
    const coverImage =
      dto.coverImage !== undefined && this.storage
        ? await this.storage.persistIfDataUrl(dto.coverImage, 'notices')
        : (dto.coverImage ?? null);

    const created = await this.prisma.notice.create({
      data: {
        title: dto.title,
        summary: dto.summary ?? null,
        content: dto.content,
        type: dto.type ?? 'Institucional',
        tags: dto.tags ?? [],
        coverImage: coverImage ?? null,
        active: dto.active ?? true,
      },
    });

    if (created.active && dto.sendPush && this.pushService) {
      await this.pushService
        .broadcastToAll({
          title: 'Nova Notícia ASSEC',
          body: created.title,
          url: `/noticias/${created.id}`,
        })
        .catch(() => {});
    }

    return created;
  }

  async findAll() {
    return this.prisma.notice.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  async findPublished() {
    const notices = await this.prisma.notice.findMany({
      where: { active: true },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        summary: true,
        type: true,
        tags: true,
        coverImage: true,
        active: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return notices.map((notice) => ({
      ...notice,
      coverImage:
        notice.coverImage && notice.coverImage.startsWith('data:')
          ? `/noticia-imagem/${notice.id}`
          : (notice.coverImage ?? null),
    }));
  }

  async findOne(id: string) {
    const notice = await this.prisma.notice.findUnique({ where: { id } });
    if (!notice) throw new NotFoundException('Aviso não encontrado');
    return notice;
  }

  async update(id: string, dto: UpdateNoticeDto) {
    const existing = await this.findOne(id);
    const nextCoverImage =
      dto.coverImage !== undefined && this.storage
        ? await this.storage.persistIfDataUrl(dto.coverImage, 'notices')
        : dto.coverImage;

    const updated = await this.prisma.notice.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.summary !== undefined && { summary: dto.summary }),
        ...(dto.content !== undefined && { content: dto.content }),
        ...(dto.type !== undefined && { type: dto.type }),
        ...(dto.tags !== undefined && { tags: dto.tags }),
        ...(nextCoverImage !== undefined && { coverImage: nextCoverImage }),
        ...(dto.active !== undefined && { active: dto.active }),
      },
    });

    if (
      this.storage &&
      existing.coverImage &&
      nextCoverImage !== undefined &&
      existing.coverImage !== updated.coverImage
    ) {
      await this.storage.deleteByUrl(existing.coverImage);
    }

    return updated;
  }

  async remove(id: string) {
    const existing = await this.findOne(id);
    const deleted = await this.prisma.notice.delete({ where: { id } });
    if (this.storage && existing.coverImage) {
      await this.storage.deleteByUrl(existing.coverImage);
    }
    return deleted;
  }
}
