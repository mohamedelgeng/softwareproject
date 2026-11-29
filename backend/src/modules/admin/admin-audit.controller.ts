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
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

@ApiTags('admin')
@ApiCookieAuth('access_token')
@Controller('admin/audit-logs')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAuditController {
  constructor(private readonly audit: AdminAuditService) {}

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
  list(@Query() query: ListAuditLogsDto) {
    return this.audit.list(query);
  }
}
