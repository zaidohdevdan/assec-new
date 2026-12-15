import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { DependentStatus, Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';
import { StorageService } from '../storage/storage.service';
import { UploadThrottleService } from '../storage/upload-throttle.service';
import {
  AdminCreateDependentDto,
  AdminUpdateDependentDto,
  CreateDependentDto,
  ReviewDependentDto,
  UpdateMyDependentDto,
} from './dependents.dto';

export const MAX_DEPENDENTS_PER_USER = 10;

export const DEPENDENT_REVIEWER_ROLES: readonly Role[] = [
  Role.ADMIN,
  Role.PRESIDENT,
  Role.EDITOR,
];

@Injectable()
export class DependentsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly uploadThrottle?: UploadThrottleService,
    @Optional() private readonly pushService?: PushService,
  ) {}

  async findMine(userId: string) {
    return this.prisma.dependent.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findPublicByUserId(userId: string) {
    return this.prisma.dependent.findMany({
      where: {
        userId,
        active: true,
        status: DependentStatus.APROVADO,
      },
      orderBy: { createdAt: 'asc' },
      select: {
        name: true,
        relationship: true,
      },
    });
  }

  async createForUser(userId: string, dto: CreateDependentDto, ip = 'unknown') {
    // Enforce anti-DoS upload throttle BEFORE decoding base64 or writing disk
    this.uploadThrottle?.consume('dependent-doc', userId, ip);

    if (!this.storage) {
      throw new InternalServerErrorException(
        'Serviço de armazenamento indisponível.',
      );
    }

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

    const storedDoc = await this.storage.savePrivateDocument(
      dto.documentDataUrl,
    );

    try {
      return await this.prisma.dependent.create({
        data: {
          userId,
          name: dto.name,
          relationship: dto.relationship,
          birthDate: dto.birthDate,
          cpf: dto.cpf ?? null,
          status: DependentStatus.PENDENTE,
          active: false,
          documentKey: storedDoc.key,
          documentMimeType: storedDoc.mimeType,
          reviewNotes: null,
          reviewedById: null,
          reviewedAt: null,
        },
      });
    } catch (error) {
      await this.storage.deletePrivateDocument(storedDoc.key).catch(() => {});
      throw error;
    }
  }

  async updateForUser(
    userId: string,
    id: string,
    dto: UpdateMyDependentDto,
    ip = 'unknown',
  ) {
    const existing = await this.prisma.dependent.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    if (existing.status === DependentStatus.APROVADO) {
      throw new ForbiddenException(
        'Dependente já aprovado não pode ser alterado diretamente. Remova o vínculo ou procure a diretoria.',
      );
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

    let newDoc: { key: string; mimeType: string } | null = null;
    if (dto.documentDataUrl) {
      this.uploadThrottle?.consume('dependent-doc', userId, ip);
      if (!this.storage) {
        throw new InternalServerErrorException(
          'Serviço de armazenamento indisponível.',
        );
      }
      newDoc = await this.storage.savePrivateDocument(dto.documentDataUrl);
    }

    try {
      const updated = await this.prisma.dependent.update({
        where: { id },
        data: {
          ...(dto.name !== undefined && { name: dto.name }),
          ...(dto.relationship !== undefined && {
            relationship: dto.relationship,
          }),
          ...(dto.birthDate !== undefined && { birthDate: dto.birthDate }),
          ...(dto.cpf !== undefined && { cpf: dto.cpf }),
          ...(newDoc !== null && {
            documentKey: newDoc.key,
            documentMimeType: newDoc.mimeType,
          }),
          // Any member edit / resubmission resets status to pending review
          status: DependentStatus.PENDENTE,
          active: false,
          reviewNotes: null,
          reviewedById: null,
          reviewedAt: null,
        },
      });

      if (newDoc && existing.documentKey) {
        await this.storage
          ?.deletePrivateDocument(existing.documentKey)
          .catch(() => {});
      }

      return updated;
    } catch (error) {
      if (newDoc) {
        await this.storage?.deletePrivateDocument(newDoc.key).catch(() => {});
      }
      throw error;
    }
  }

  async removeForUser(userId: string, id: string) {
    const existing = await this.prisma.dependent.findFirst({
      where: { id, userId },
      select: { id: true, documentKey: true },
    });

    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    const deleted = await this.prisma.dependent.delete({
      where: { id },
    });

    if (existing.documentKey) {
      await this.storage
        ?.deletePrivateDocument(existing.documentKey)
        .catch(() => {});
    }

    return deleted;
  }

  async findReviewQueue(
    statusFilter?: 'PENDENTE' | 'APROVADO' | 'REJEITADO' | 'ALL',
  ) {
    const where =
      statusFilter && statusFilter !== 'ALL'
        ? { status: statusFilter }
        : undefined;

    const [items, pending, approved, rejected] = await Promise.all([
      this.prisma.dependent.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              matricula: true,
              org: true,
              cpf: true,
            },
          },
          reviewedBy: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
      }),
      this.prisma.dependent.count({
        where: { status: DependentStatus.PENDENTE },
      }),
      this.prisma.dependent.count({
        where: { status: DependentStatus.APROVADO },
      }),
      this.prisma.dependent.count({
        where: { status: DependentStatus.REJEITADO },
      }),
    ]);

    return {
      items,
      counts: { pending, approved, rejected },
    };
  }

  async reviewDependent(
    id: string,
    reviewerId: string,
    dto: ReviewDependentDto,
  ) {
    const existing = await this.prisma.dependent.findUnique({
      where: { id },
      select: { id: true, userId: true, name: true },
    });

    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    const nextStatus =
      dto.decision === 'APROVADO'
        ? DependentStatus.APROVADO
        : DependentStatus.REJEITADO;
    const nextActive = nextStatus === DependentStatus.APROVADO;

    const updated = await this.prisma.dependent.update({
      where: { id },
      data: {
        status: nextStatus,
        active: nextActive,
        reviewNotes: dto.reviewNotes ?? null,
        reviewedById: reviewerId,
        reviewedAt: new Date(),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            matricula: true,
            org: true,
            cpf: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            name: true,
            role: true,
          },
        },
      },
    });

    // Best-effort in-app notification for the associate
    try {
      const notificationRepo = (
        this.prisma as unknown as {
          notification?: { create?: (args: unknown) => Promise<unknown> };
        }
      ).notification;

      if (notificationRepo?.create) {
        await notificationRepo.create({
          data: {
            userId: existing.userId,
            title:
              nextStatus === DependentStatus.APROVADO
                ? 'Dependente aprovado'
                : 'Cadastro de dependente rejeitado',
            content:
              nextStatus === DependentStatus.APROVADO
                ? `O dependente ${existing.name} foi aprovado e já está ativo em sua carteira digital.`
                : `O cadastro do dependente ${existing.name} precisa de ajuste: ${dto.reviewNotes}`,
          },
        });
      }
    } catch {
      // Notifications must never break the review transaction
    }

    await this.pushService
      ?.sendToUser(existing.userId, {
        title:
          nextStatus === DependentStatus.APROVADO
            ? 'Dependente aprovado'
            : 'Cadastro de dependente rejeitado',
        body:
          nextStatus === DependentStatus.APROVADO
            ? `${existing.name} já está ativo(a) em sua Carteira Digital.`
            : `${existing.name} precisa de ajuste na documentação.`,
        url: '/portal/dependentes',
      })
      .catch(() => {});

    return updated;
  }

  async getAuthorizedDocument(
    id: string,
    requesterId: string,
    requesterRole: Role,
  ) {
    const dependent = await this.prisma.dependent.findUnique({
      where: { id },
      select: { id: true, userId: true, documentKey: true },
    });

    if (!dependent) {
      throw new NotFoundException('Dependente não encontrado.');
    }

    const isOwner = dependent.userId === requesterId;
    const isReviewer = DEPENDENT_REVIEWER_ROLES.includes(requesterRole);

    if (!isOwner && !isReviewer) {
      throw new ForbiddenException(
        'Acesso negado ao documento comprobatório do dependente.',
      );
    }

    if (!dependent.documentKey) {
      throw new NotFoundException('Documento comprobatório não anexado.');
    }

    if (!this.storage) {
      throw new InternalServerErrorException(
        'Serviço de armazenamento indisponível.',
      );
    }

    return this.storage.resolveSafePrivateDocument(dependent.documentKey);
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

  async createForUserAdmin(userId: string, dto: AdminCreateDependentDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('Associado não encontrado.');
    }

    const count = await this.prisma.dependent.count({ where: { userId } });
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

    const storedDoc =
      dto.documentDataUrl && this.storage
        ? await this.storage.savePrivateDocument(dto.documentDataUrl)
        : null;

    const active = dto.active ?? true;
    return this.prisma.dependent.create({
      data: {
        userId,
        name: dto.name,
        relationship: dto.relationship,
        birthDate: dto.birthDate,
        cpf: dto.cpf ?? null,
        status: active ? DependentStatus.APROVADO : DependentStatus.PENDENTE,
        active,
        documentKey: storedDoc?.key ?? null,
        documentMimeType: storedDoc?.mimeType ?? null,
      },
    });
  }

  async updateAdmin(id: string, dto: AdminUpdateDependentDto) {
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
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.reviewNotes !== undefined && { reviewNotes: dto.reviewNotes }),
      },
    });
  }

  async removeAdmin(id: string) {
    const existing = await this.prisma.dependent.findUnique({
      where: { id },
      select: { id: true, documentKey: true },
    });
    if (!existing) {
      throw new NotFoundException('Dependente não encontrado.');
    }
    const deleted = await this.prisma.dependent.delete({ where: { id } });
    if (existing.documentKey) {
      await this.storage
        ?.deletePrivateDocument(existing.documentKey)
        .catch(() => {});
    }
    return deleted;
  }
}
