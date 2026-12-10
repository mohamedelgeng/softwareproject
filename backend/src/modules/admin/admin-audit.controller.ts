import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminAuditService } from './admin-audit.service';
import { AdminProvidersService } from './admin-providers.service';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

@ApiTags('admin')
@ApiCookieAuth('access_token')
@Controller('admin/audit-logs')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService, private readonly providers: AdminProvidersService) {}

  @Get()
  @ApiOperation({
    summary: '[GEN-07] List the admin audit log',
    description:
      'Returns admin actions (account and moderator suspensions/reactivations, provider deactivations/reactivations, report resolutions, content hidden or deleted), newest first, ten per page. Filters for action, actor, target type, target ID and date range can be combined. A date-only "to" value includes that whole day (UTC).',
  })
  @ApiOkResponse({ description: 'Paginated audit events with the acting admin and, for account actions, the affected account.' })
  @ApiBadRequestResponse({ description: 'A filter value is invalid, or "from" is after "to".' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may read the audit log.' })
  async list(@Query() query: ListAuditLogsDto) {
    const result = await this.audit.list(query);
    // Provider events show the hotel or airline name.
    const names = await this.providers.names(result.items.filter((e) => e.targetId && (e.targetType === 'hotel' || e.targetType === 'airline')).map((e) => ({ type: e.targetType, id: e.targetId as string })));
    return { ...result, items: result.items.map((e) => ({ ...e, targetLabel: names.get(`${e.targetType}:${e.targetId}`) ?? null })) };
  }
}
