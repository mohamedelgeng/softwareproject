import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiPropertyOptional, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { DashboardsService } from './dashboards.service';

export class DashboardPeriodDto {
  @ApiPropertyOptional({ enum: [7, 30, 90], default: 30, description: 'Length of the period in days, ending today.' })
  @IsOptional() @Type(() => Number) @IsIn([7, 30, 90])
  days?: number;
}

@ApiTags('dashboards')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
@Controller('dashboards')
export class DashboardsController {
  constructor(private readonly dashboards: DashboardsService) {}

  @Get('admin')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[ACC-04] Admin overview: revenue, refunds and bookings per provider for the period, hold outcomes, accounts and open reports' })
  @ApiOkResponse({ description: 'Figures for the period and the previous period of the same length.' })
  @ApiForbiddenResponse({ description: 'Only administrators may view platform analytics.' })
  admin(@Query() query: DashboardPeriodDto) {
    return this.dashboards.admin(query.days ?? 30);
  }

  @Get('provider')
  @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: "[ACC-04] Moderator overview of their own airline or hotel: revenue, load factor or occupancy, routes or rooms, ratings" })
  @ApiOkResponse({ description: 'Figures for the moderator’s provider only.' })
  @ApiForbiddenResponse({ description: 'Only a moderator linked to a provider may view it.' })
  provider(@CurrentUser() user: AuthenticatedUser, @Query() query: DashboardPeriodDto) {
    return this.dashboards.provider(user, query.days ?? 30);
  }
}
