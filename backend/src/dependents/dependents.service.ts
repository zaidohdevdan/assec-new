import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDependentDto, UpdateDependentDto } from './dependents.dto';

export const MAX_DEPENDENTS_PER_USER = 10;

@Injectable()
export class DependentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findMine(userId: string) {
    return this.prisma.dependent.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findPublicByUserId(userId: string) {
    return this.prisma.dependent.findMany({
      where: { userId, active: true },
      orderBy: { createdAt: 'asc' },
      select: {
        name: true,
        relationship: true,
      },
    });
  }

  async createForUser(userId: string, dto: CreateDependentDto) {
    const count = await this.prisma.dependent.count({
      where: { userId },
    });

    if (count >= MAX_DEPENDENTS_PER_USER) {
      throw new BadRequestException(
        `Limite máximo de ${MAX_DEPENDENTS_PER_USER} dependentes por associado atingido.`,
      );
    }

    if (dto.cpf) {
      const existingCpf = await this.prisma.dependent.findFirst({
        where: { userId, cpf: dto.cpf },
        select: { id: true },
      });
      if (existingCpf) {
        throw new ConflictException(
          'Já existe um dependente cadastrado com este CPF.',
        );
      }
    }

    return this.prisma.dependent.create({
      data: {
        userId,
        name: dto.name,
        relationship: dto.relationship,
        birthDate: dto.birthDate,
        cpf: dto.cpf ?? null,
        active: true,
      },
    });
  }

  async updateForUser(userId: string, id: string, dto: UpdateDependentDto) {
    const existing = await this.prisma.dependent.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    if (dto.cpf) {
      const duplicateCpf = await this.prisma.dependent.findFirst({
        where: {
          userId,
          cpf: dto.cpf,
          NOT: { id },
        },
        select: { id: true },
      });
      if (duplicateCpf) {
        throw new ConflictException(
          'Já existe outro dependente cadastrado com este CPF.',
        );
      }
    }

    return this.prisma.dependent.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.relationship !== undefined && {
          relationship: dto.relationship,
        }),
        ...(dto.birthDate !== undefined && { birthDate: dto.birthDate }),
        ...(dto.cpf !== undefined && { cpf: dto.cpf }),
        ...(dto.active !== undefined && { active: dto.active }),
      },
    });
  }

  async removeForUser(userId: string, id: string) {
    const existing = await this.prisma.dependent.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    return this.prisma.dependent.delete({
      where: { id },
    });
  }

  async findByUserIdAdmin(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('Associado não encontrado.');
    }
    return this.findMine(userId);
  }

  async createForUserAdmin(userId: string, dto: CreateDependentDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('Associado não encontrado.');
    }
    return this.createForUser(userId, dto);
  }

  async updateAdmin(id: string, dto: UpdateDependentDto) {
    const existing = await this.prisma.dependent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    if (dto.cpf) {
      const duplicateCpf = await this.prisma.dependent.findFirst({
        where: {
          userId: existing.userId,
          cpf: dto.cpf,
          NOT: { id },
        },
        select: { id: true },
      });
      if (duplicateCpf) {
        throw new ConflictException(
          'Já existe outro dependente cadastrado com este CPF para este associado.',
        );
      }
    }

    return this.prisma.dependent.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.relationship !== undefined && {
          relationship: dto.relationship,
        }),
        ...(dto.birthDate !== undefined && { birthDate: dto.birthDate }),
        ...(dto.cpf !== undefined && { cpf: dto.cpf }),
        ...(dto.active !== undefined && { active: dto.active }),
      },
    });
  }

  async removeAdmin(id: string) {
    const existing = await this.prisma.dependent.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }
    return this.prisma.dependent.delete({ where: { id } });
  }
}
