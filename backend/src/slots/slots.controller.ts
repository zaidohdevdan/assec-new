import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { SlotsService } from './slots.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { type AuthenticatedRequest } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { type CreateSlotsDto, createSlotsSchema } from './slots.dto';

@Controller('slots')
@UseGuards(AuthGuard)
export class SlotsController {
  constructor(private readonly slotsService: SlotsService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.PROFESSIONAL, Role.ADMIN)
  create(
    @Request() req: AuthenticatedRequest,
    @Body(new ZodValidationPipe(createSlotsSchema)) body: CreateSlotsDto,
  ) {
    const professionalId = req.user.sub;
    if ('slots' in body) {
      return this.slotsService.createBatch(professionalId, body.slots);
    }
    return this.slotsService.create(professionalId, body);
  }

  @Get()
  findAll(
    @Request() req: AuthenticatedRequest,
    @Query('type') type?: string,
    @Query('professionalId') professionalId?: string,
  ) {
    // Querying by specialty type (used by associates when booking available future slots)
    if (type) {
      return this.slotsService.findAll({ type });
    }

    // Listing a professional's full slot schedule (with booked user details) is restricted
    if (req.user.role !== Role.PROFESSIONAL && req.user.role !== Role.ADMIN) {
      throw new ForbiddenException('Acesso negado.');
    }

    const idToUse =
      req.user.role === Role.ADMIN && professionalId
        ? professionalId
        : req.user.sub;

    return this.slotsService.findAll({ professionalId: idToUse });
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.PROFESSIONAL, Role.ADMIN)
  remove(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    const professionalId = req.user.sub;
    return this.slotsService.remove(id, professionalId);
  }
}
