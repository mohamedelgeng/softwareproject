import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccountsService } from '../accounts/accounts.service';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ListAccountsDto } from './dto/list-accounts.dto';

@ApiTags('admin')
@ApiCookieAuth('access_token')
@Controller('admin/accounts')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @ApiOperation({
    summary: '[ACC-14] List accounts for administrators',
    description:
      'Returns a paginated account list. Search matches account name or email; role and status filters can be combined.',
  })
  @ApiOkResponse({ description: 'Paginated account list.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may list accounts.' })
  listAccounts(@Query() query: ListAccountsDto) {
    return this.accounts.listForAdmin(query);
  }
}
