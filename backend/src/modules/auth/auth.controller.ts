import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CookieOptions, Request, Response } from 'express';
import { AccountsService, PublicUser } from '../accounts/accounts.service';
import { ChangePasswordDto } from '../accounts/dto/change-password.dto';
import { RegisterDto } from '../accounts/dto/register.dto';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { AllowPasswordChangePending } from './allow-password-change-pending.decorator';
import { CurrentUser } from './current-user.decorator';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto, ResetPasswordDto, VerifyEmailDto } from './dto/password-reset.dto';
import { AccountEmailService } from './account-email.service';
import { AuthenticatedUser } from './auth.types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly accounts: AccountsService,
    private readonly accountEmail: AccountEmailService,
  ) {}

  @Post('register')
  @ApiCreatedResponse({ description: 'Account created; a verification link is emailed (ACC-02).' })
  async register(@Body() dto: RegisterDto): Promise<PublicUser> {
    const user = await this.auth.register(dto);
    void this.accountEmail.sendVerification(user);
    return user;
  }

  @Get('verify-email')
  @ApiOkResponse({ description: '[ACC-02] Email address confirmed; booking is now allowed.' })
  async verifyEmail(@Query() dto: VerifyEmailDto): Promise<{ status: 'verified' }> {
    await this.accountEmail.verifyEmail(dto.token);
    return { status: 'verified' };
  }

  @Post('verify-email/resend')
  @HttpCode(HttpStatus.OK)
  @UseGuards(AuthGuard)
  @AllowPasswordChangePending()
  @ApiCookieAuth('access_token')
  @ApiOkResponse({ description: '[ACC-02] A new verification link is emailed; earlier links stop working.' })
  async resendVerification(@CurrentUser() currentUser: AuthenticatedUser): Promise<{ status: 'sent' | 'already-verified' }> {
    if (currentUser.emailVerified) return { status: 'already-verified' };
    await this.accountEmail.sendVerification(currentUser);
    return { status: 'sent' };
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: '[ACC-07] Always the same answer, whether or not the email has an account.' })
  forgotPassword(@Body() dto: ForgotPasswordDto): { message: string } {
    this.accountEmail.requestPasswordReset(dto.email);
    return { message: 'If an account uses this email, a reset link is on its way. It expires in 30 minutes.' };
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: '[ACC-07] Password changed with a single-use emailed link; every session is signed out.' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<{ status: 'ok' }> {
    await this.accountEmail.resetPassword(dto.token, dto.newPassword);
    return { status: 'ok' };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Authenticated; session cookies are set.' })
  @ApiUnauthorizedResponse({ description: 'Invalid email or password.' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ user: PublicUser }> {
    const { user, accessToken, refreshToken } = await this.auth.login(
      dto.email,
      dto.password,
    );
    this.setSessionCookies(response, accessToken, refreshToken);
    return { user };
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ description: 'Session renewed; rotated cookies are set.' })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<{ status: 'ok' }> {
    // Refresh is cookie-authenticated separately from the short-lived access token.
    const refreshToken = this.auth.readCookie(request.headers.cookie, 'refresh_token');
    if (!refreshToken) {
      throw new UnauthorizedException('Session expired. Please log in again.');
    }
    const tokens = await this.auth.refresh(refreshToken);
    this.setSessionCookies(response, tokens.accessToken, tokens.refreshToken);
    return { status: 'ok' };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse({ description: 'Session revoked and cookies cleared.' })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.auth.logout(request.headers.cookie);
    response.clearCookie('access_token', this.cookieOptions());
    response.clearCookie('refresh_token', this.cookieOptions());
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @AllowPasswordChangePending()
  @ApiCookieAuth('access_token')
  @ApiOkResponse({ description: 'The authenticated account.' })
  async getMe(@CurrentUser() currentUser: AuthenticatedUser): Promise<PublicUser> {
    const user = await this.accounts.findById(currentUser.id);
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    return this.accounts.toPublicUser(user);
  }

  @Post('password')
  @UseGuards(AuthGuard)
  @AllowPasswordChangePending()
  @ApiCookieAuth('access_token')
  @ApiOkResponse({ description: 'Password changed and existing sessions revoked.' })
  async changePassword(
    @Res({ passthrough: true }) response: Response,
    @CurrentUser() currentUser: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<{ status: 'ok' }> {
    await this.auth.changePassword(
      currentUser.id,
      dto.currentPassword,
      dto.newPassword,
    );
    response.clearCookie('access_token', this.cookieOptions());
    response.clearCookie('refresh_token', this.cookieOptions());
    return { status: 'ok' };
  }

  private setSessionCookies(
    response: Response,
    accessToken: string,
    refreshToken: string,
  ): void {
    response.cookie('access_token', accessToken, {
      ...this.cookieOptions(),
      maxAge: 15 * 60 * 1000,
    });
    response.cookie('refresh_token', refreshToken, {
      ...this.cookieOptions(),
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
  }

  /**
   * ACC-19: httpOnly, Secure, SameSite cookies. They are site-wide (path "/") because the
   * Next.js frontend serves the API on the same origin (/api/* is proxied) and its server
   * must receive the session on page requests to render authenticated pages and to renew
   * an expired access token.
   */
  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    };
  }
}
