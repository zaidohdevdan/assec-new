import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class BenefitsService {
  constructor(
    private prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
  ) {}

  async create(data: Prisma.BenefitCreateInput) {
    if (this.storage && typeof data.image === 'string') {
      const persistedImage = await this.storage.persistIfDataUrl(
        data.image,
        'benefits',
      );
      return this.prisma.benefit.create({
        data: { ...data, image: persistedImage ?? null },
      });
    }
    return this.prisma.benefit.create({ data });
  }

  async findAll() {
    return this.prisma.benefit.findMany({
      orderBy: { title: 'asc' },
    });
  }

  async findPublished() {
    return this.prisma.benefit.findMany({
      where: { active: true },
      orderBy: { title: 'asc' },
    });
  }

  async findOne(id: string) {
    const benefit = await this.prisma.benefit.findUnique({ where: { id } });
    if (!benefit) throw new NotFoundException('Benefício não encontrado');
    return benefit;
  }

  async update(id: string, data: Prisma.BenefitUpdateInput) {
    const existing = await this.findOne(id);
    let updatePayload = data;

    if (
      this.storage &&
      data.image !== undefined &&
      (typeof data.image === 'string' || data.image === null)
    ) {
      const persistedImage = await this.storage.persistIfDataUrl(
        data.image,
        'benefits',
      );
      updatePayload = { ...data, image: persistedImage ?? null };
    }

    const updated = await this.prisma.benefit.update({
      where: { id },
      data: updatePayload,
    });

    if (
      this.storage &&
      existing.image &&
      updatePayload.image !== undefined &&
      existing.image !== updated.image
    ) {
      await this.storage.deleteByUrl(existing.image);
    }

    return updated;
  }

  async remove(id: string) {
    const existing = await this.findOne(id);
    const deleted = await this.prisma.benefit.delete({ where: { id } });
    if (this.storage && existing.image) {
      await this.storage.deleteByUrl(existing.image);
    }
    return deleted;
  }
}
