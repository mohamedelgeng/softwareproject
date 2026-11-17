import { Body, Controller, Get, NotFoundException, Patch, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { AccountsService, PublicUser } from '../accounts/accounts.service';
import { UpdateProfileDto } from '../accounts/dto/update-profile.dto';
import { AuthGuard } from './auth.guard';
import { AuthenticatedUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';

@ApiTags('accounts')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard)
@Controller('accounts/me')
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @ApiOkResponse({ description: 'The authenticated account.' })
  async getMe(@CurrentUser() currentUser: AuthenticatedUser): Promise<PublicUser> {
    const user = await this.accounts.findById(currentUser.id);
    if (!user) throw new NotFoundException('Account not found.');
    return this.accounts.toPublicUser(user);
  }

  @Patch()
  @ApiOkResponse({ description: 'Updated account profile.' })
  updateMe(
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    return this.accounts.updateProfile(currentUser.id, dto);
  }
}
