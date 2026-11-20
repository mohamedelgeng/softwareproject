import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ALLOW_PASSWORD_CHANGE_PENDING } from './allow-password-change-pending.decorator';
import { AuthService } from './auth.service';
import { AuthenticatedUser } from './auth.types';

type AuthenticatedRequest = Request & { authenticatedUser: AuthenticatedUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.auth.readCookie(request.headers.cookie, 'access_token');
    const authenticatedUser = await this.auth.authenticateAccessToken(token);
    const canProceedBeforePasswordChange = this.reflector.getAllAndOverride<boolean>(
      ALLOW_PASSWORD_CHANGE_PENDING,
      [context.getHandler(), context.getClass()],
    );
    if (authenticatedUser.mustChangePassword && !canProceedBeforePasswordChange) {
      throw new ForbiddenException('Change your temporary password to continue.');
    }
    request.authenticatedUser = authenticatedUser;
    return true;
  }
}
