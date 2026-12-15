import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Request,
  Res,
  StreamableFile,
  UseGuards,
  UsePipes,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { createReadStream } from 'fs';
import * as fsPromises from 'fs/promises';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { StorageService } from './storage.service';
import { CATEGORY_ALLOWED_ROLES, UPLOAD_CATEGORIES } from './storage.types';
import { UploadThrottleService } from './upload-throttle.service';

const uploadBodySchema = z
  .object({
    category: z.enum(UPLOAD_CATEGORIES),
    dataUrl: z.string().min(1, 'Imagem é obrigatória.'),
  })
  .strip();

type UploadBodyDto = z.infer<typeof uploadBodySchema>;

@Controller()
export class StorageController {
  constructor(
    private readonly storageService: StorageService,
    private readonly uploadThrottle: UploadThrottleService,
  ) {}

  @Post('storage/upload')
  @UseGuards(AuthGuard)
  @UsePipes(new ZodValidationPipe(uploadBodySchema))
  async uploadImage(
    @Request() req: AuthenticatedRequest,
    @Body() body: UploadBodyDto,
  ) {
    const allowedRoles = CATEGORY_ALLOWED_ROLES[body.category];
    if (!allowedRoles.includes(req.user.role as Role)) {
      throw new ForbiddenException(
        'Você não tem permissão para enviar arquivos nesta categoria.',
      );
    }

    const ip = (req as AuthenticatedRequest & { ip?: string }).ip || 'unknown';
    this.uploadThrottle.consume('public-image', req.user.sub, ip);

    return this.storageService.saveDataUrl(body.dataUrl, body.category);
  }

  @Get('uploads/:category/:filename')
  async serveUpload(
    @Param('category') category: string,
    @Param('filename') filename: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { filePath, mimeType } = this.storageService.resolveSafeFile(
      category,
      filename,
    );

    try {
      await fsPromises.access(filePath);
    } catch {
      throw new NotFoundException('Arquivo não encontrado.');
    }

    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

    return new StreamableFile(createReadStream(filePath));
  }
}
