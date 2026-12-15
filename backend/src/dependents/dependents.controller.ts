import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import * as fsPromises from 'fs/promises';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type AdminCreateDependentDto,
  type AdminUpdateDependentDto,
  type CreateDependentDto,
  type ReviewDependentDto,
  type UpdateMyDependentDto,
  adminCreateDependentSchema,
  adminUpdateDependentSchema,
  createDependentSchema,
  reviewDependentSchema,
  updateMyDependentSchema,
} from './dependents.dto';
import { DependentsService } from './dependents.service';

const ALLOWED_REVIEW_FILTERS = [
  'PENDENTE',
  'APROVADO',
  'REJEITADO',
  'ALL',
] as const;

type ReviewFilter = (typeof ALLOWED_REVIEW_FILTERS)[number];

@Controller('dependents')
@UseGuards(AuthGuard)
export class DependentsController {
  constructor(private readonly dependentsService: DependentsService) {}

  @Get('me')
  findMine(@Request() req: AuthenticatedRequest) {
    return this.dependentsService.findMine(req.user.sub);
  }

  @Post('me')
  createMine(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createDependentSchema)) dto: CreateDependentDto,
  ) {
    const ip = (req as AuthenticatedRequest & { ip?: string }).ip || 'unknown';
    return this.dependentsService.createForUser(req.user.sub, dto, ip);
  }

  @Patch('me/:id')
  updateMine(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateMyDependentSchema))
    dto: UpdateMyDependentDto,
  ) {
    const ip = (req as AuthenticatedRequest & { ip?: string }).ip || 'unknown';
    return this.dependentsService.updateForUser(req.user.sub, id, dto, ip);
  }

  @Delete('me/:id')
  removeMine(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.dependentsService.removeForUser(req.user.sub, id);
  }

  @Get('review')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT, Role.EDITOR)
  findReviewQueue(@Query('status') status?: string) {
    if (status && !ALLOWED_REVIEW_FILTERS.includes(status as ReviewFilter)) {
      throw new BadRequestException('Filtro de status inválido.');
    }
    return this.dependentsService.findReviewQueue(
      (status as ReviewFilter) || undefined,
    );
  }

  @Get('user/:userId')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT, Role.EDITOR)
  findByUserAdmin(@Param('userId') userId: string) {
    return this.dependentsService.findByUserIdAdmin(userId);
  }

  @Post('user/:userId')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  createForUserAdmin(
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(adminCreateDependentSchema))
    dto: AdminCreateDependentDto,
  ) {
    return this.dependentsService.createForUserAdmin(userId, dto);
  }

  @Get(':id/document')
  async downloadDocument(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filePath, mimeType, ext } =
      await this.dependentsService.getAuthorizedDocument(
        id,
        req.user.sub,
        req.user.role as Role,
      );

    try {
      await fsPromises.access(filePath);
    } catch {
      throw new NotFoundException('Arquivo não encontrado no armazenamento.');
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="documento-dependente.${ext}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');

    return new StreamableFile(createReadStream(filePath));
  }

  @Patch(':id/review')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT, Role.EDITOR)
  reviewDependent(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(reviewDependentSchema)) dto: ReviewDependentDto,
  ) {
    return this.dependentsService.reviewDependent(id, req.user.sub, dto);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  updateAdmin(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(adminUpdateDependentSchema))
    dto: AdminUpdateDependentDto,
  ) {
    return this.dependentsService.updateAdmin(id, dto);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  removeAdmin(@Param('id') id: string) {
    return this.dependentsService.removeAdmin(id);
  }
}
