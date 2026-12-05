import { Body, Controller, Get, NotFoundException, Patch, Post, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Response, CookieOptions } from 'express';
import { AccountsService, PublicUser } from '../accounts/accounts.service';
import { UpdateProfileDto } from '../accounts/dto/update-profile.dto';
import { AuthGuard } from './auth.guard';
import { AuthenticatedUser } from './auth.types';
import { CurrentUser } from './current-user.decorator';
import { AuthService } from './auth.service';
import { DeactivateAccountDto } from '../accounts/dto/deactivate-account.dto';

@ApiTags('accounts')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard)
@Controller('accounts/me')
export class AccountsController {
  constructor(private readonly accounts: AccountsService, private readonly auth:AuthService) {}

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

  @Post('deactivate')
  @ApiOkResponse({ description: 'Account deactivated and current authentication cookies cleared.' })
  async deactivate(@CurrentUser() user:AuthenticatedUser,@Body() dto:DeactivateAccountDto,@Res({passthrough:true}) response:Response) {
    await this.accounts.deactivateOwnAccount(user.id);
    await this.auth.revokeAllSessionsForUser(user.id);
    response.clearCookie('access_token',this.cookieOptions());
    response.clearCookie('refresh_token',this.cookieOptions());
    return {deactivated:true};
  }

  // Same options as AuthController: site-wide so the Next.js server can read the session on page requests.
  private cookieOptions():CookieOptions { return {httpOnly:true,secure:true,sameSite:'lax',path:'/'}; }
}
