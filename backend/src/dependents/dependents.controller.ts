import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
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
  type CreateDependentDto,
  createDependentSchema,
  type UpdateDependentDto,
  updateDependentSchema,
} from './dependents.dto';
import { DependentsService } from './dependents.service';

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
    return this.dependentsService.createForUser(req.user.sub, dto);
  }

  @Patch('me/:id')
  updateMine(
    @Request() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDependentSchema)) dto: UpdateDependentDto,
  ) {
    return this.dependentsService.updateForUser(req.user.sub, id, dto);
  }

  @Delete('me/:id')
  removeMine(@Request() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.dependentsService.removeForUser(req.user.sub, id);
  }

  @Get('user/:userId')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT)
  findByUserAdmin(@Param('userId') userId: string) {
    return this.dependentsService.findByUserIdAdmin(userId);
  }

  @Post('user/:userId')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  createForUserAdmin(
    @Param('userId') userId: string,
    @Body(new ZodValidationPipe(createDependentSchema)) dto: CreateDependentDto,
  ) {
    return this.dependentsService.createForUserAdmin(userId, dto);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  updateAdmin(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateDependentSchema)) dto: UpdateDependentDto,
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
