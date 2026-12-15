import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type BroadcastPushDto,
  type SubscribePushDto,
  type UnsubscribePushDto,
  broadcastPushSchema,
  subscribePushSchema,
  unsubscribePushSchema,
} from './push.dto';
import { PushService } from './push.service';

@Controller('push')
@UseGuards(AuthGuard)
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Get('config')
  getConfig(@Request() req: AuthenticatedRequest) {
    return this.pushService.getStatusForUser(req.user.sub);
  }

  @Post('subscribe')
  subscribe(
    @Request() req: AuthenticatedRequest & { headers?: Record<string, string> },
    @Body(new ZodValidationPipe(subscribePushSchema)) dto: SubscribePushDto,
  ) {
    const userAgent =
      typeof req.headers?.['user-agent'] === 'string'
        ? req.headers['user-agent']
        : undefined;
    return this.pushService.subscribe(req.user.sub, dto, userAgent);
  }

  @Delete('subscribe')
  @HttpCode(HttpStatus.OK)
  unsubscribe(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(unsubscribePushSchema)) dto: UnsubscribePushDto,
  ) {
    return this.pushService.unsubscribe(req.user.sub, dto.endpoint);
  }

  @Post('test')
  @HttpCode(HttpStatus.OK)
  sendTest(@Request() req: AuthenticatedRequest) {
    return this.pushService.sendToUser(req.user.sub, {
      title: 'ASSEC • Notificações Ativas',
      body: 'Seu dispositivo está configurado para receber avisos oficiais da ASSEC.',
      url: '/portal',
    });
  }

  @Post('broadcast')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT, Role.EDITOR)
  @HttpCode(HttpStatus.OK)
  broadcast(
    @Body(new ZodValidationPipe(broadcastPushSchema)) dto: BroadcastPushDto,
  ) {
    return this.pushService.broadcastToAll({
      title: dto.title,
      body: dto.body,
      url: dto.url ?? '/noticias',
    });
  }
}
