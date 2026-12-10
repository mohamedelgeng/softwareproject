import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiForbiddenResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminProvidersService } from './admin-providers.service';
import { ListProvidersDto } from './dto/list-providers.dto';

@ApiTags('admin')
@ApiCookieAuth('access_token')
@Controller('admin/providers')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminProvidersController {
  constructor(private readonly providers: AdminProvidersService) {}

  @Get()
  @ApiOperation({
    summary: '[ACC-13, ACC-15] List hotels or airlines for administrators',
    description: 'Hotels or airlines (active and deactivated), newest first, with their moderator. Filter by status, search by name (and airline code or hotel city), or only providers without a moderator.',
  })
  @ApiOkResponse({ description: 'Paginated providers with counts per status.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may list providers.' })
  list(@Query() query: ListProvidersDto) {
    return this.providers.list(query);
  }
}
