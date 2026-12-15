import {
  Controller,
  Get,
  Put,
  Delete,
  Param,
  Request,
  Body,
  UseGuards,
  ForbiddenException,
  Post,
  Optional,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { DependentsService } from '../dependents/dependents.service';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role, Prisma } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/auth.types';

@Controller('users')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    @Optional() private readonly dependentsService?: DependentsService,
  ) {}

  @Put('me')
  async updateProfile(
    @Request() req: AuthenticatedRequest,
    @Body()
    data: Partial<{
      displayName: string;
      avatarUrl: string;
    }>,
  ) {
    const userId = req.user.sub;
    const updatePayload: Partial<{
      displayName: string | null;
      avatarUrl: string | null;
    }> = {};
    if (data.displayName !== undefined) {
      updatePayload.displayName =
        data.displayName.trim() === '' ? null : data.displayName.trim();
    }
    if (data.avatarUrl !== undefined) updatePayload.avatarUrl = data.avatarUrl;

    return this.usersService.update(userId, updatePayload);
  }

  @Get('me/export')
  async exportMyData(@Request() req: AuthenticatedRequest) {
    const userId = req.user.sub;
    const user = await this.usersService.findById(userId);
    const dependents = this.dependentsService
      ? await this.dependentsService.findMine(userId)
      : [];
    return {
      ...user,
      dependents,
    };
  }

  @Delete('me')
  async deleteMyAccount(@Request() req: AuthenticatedRequest) {
    const userId = req.user.sub;
    return this.usersService.deleteUser(userId);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN, Role.PRESIDENT)
  async findAll() {
    return this.usersService.findAll();
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Request() req: AuthenticatedRequest) {
    if (
      req.user.role !== Role.ADMIN &&
      req.user.role !== Role.PRESIDENT &&
      req.user.sub !== id
    ) {
      throw new ForbiddenException('Acesso negado');
    }
    return this.usersService.findById(id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async create(@Body() data: Prisma.UserCreateInput) {
    return this.usersService.create(data);
  }

  @Put(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async update(
    @Param('id') id: string,
    @Body() data: Parameters<UsersService['update']>[1],
  ) {
    return this.usersService.update(id, data);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(Role.ADMIN)
  async delete(@Param('id') id: string) {
    return this.usersService.deleteUser(id);
  }
}
