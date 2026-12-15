import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { SchedulesService } from './schedules.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { type AuthenticatedRequest } from '../auth/auth.types';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  type CreateScheduleDto,
  type ListSchedulesQueryDto,
  type UpdateAttendanceDto,
  type UpdateScheduleDto,
  createScheduleSchema,
  listSchedulesQuerySchema,
  updateAttendanceSchema,
  updateScheduleSchema,
} from './schedules.dto';

@Controller('schedules')
@UseGuards(AuthGuard)
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Get('admin/list')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT)
  findAllAdmin() {
    return this.schedulesService.findAll();
  }

  @Post()
  create(
    @Body(new ZodValidationPipe(createScheduleSchema)) body: CreateScheduleDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.schedulesService.create({
      userId: req.user.sub,
      slotId: body.slotId,
      title: body.title,
      info: body.info,
    });
  }

  @Get()
  findByUser(
    @Request() req: AuthenticatedRequest,
    @Query(new ZodValidationPipe(listSchedulesQuerySchema))
    query: ListSchedulesQueryDto,
    @Query() rawQuery: Record<string, string | undefined>,
  ) {
    const wantsPaginated =
      rawQuery.paginated === 'true' ||
      rawQuery.page !== undefined ||
      rawQuery.limit !== undefined ||
      rawQuery.status !== undefined ||
      rawQuery.type !== undefined ||
      rawQuery.search !== undefined;

    if (wantsPaginated) {
      return this.schedulesService.findByUserPaginated(req.user.sub, query);
    }

    return this.schedulesService.findByUser(req.user.sub);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.schedulesService.findOne(id, req.user);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateScheduleSchema)) body: UpdateScheduleDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.schedulesService.update(id, req.user.sub, body);
  }

  @Patch(':id/attendance')
  @UseGuards(RolesGuard)
  @Roles(Role.PROFESSIONAL, Role.ADMIN)
  updateAttendance(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateAttendanceSchema))
    body: UpdateAttendanceDto,
    @Request() req: AuthenticatedRequest,
  ) {
    return this.schedulesService.updateAttendance(id, req.user, body.status);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    return this.schedulesService.remove(id, req.user.sub);
  }
}
