import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthenticatedUser } from './auth.types';
import { REQUIRED_ROLES_KEY } from './roles.decorator';

type AuthenticatedRequest = Request & { authenticatedUser?: AuthenticatedUser };

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      REQUIRED_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles?.length) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.authenticatedUser) {
      throw new ForbiddenException('An authenticated account is required.');
    }
    if (!requiredRoles.includes(request.authenticatedUser.role as UserRole)) {
      throw new ForbiddenException('You do not have permission to perform this action.');
    }
    return true;
  }
}
