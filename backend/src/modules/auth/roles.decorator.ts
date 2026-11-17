import { SetMetadata } from '@nestjs/common';
import { UserRole } from '../accounts/schemas/user.schema';

export const REQUIRED_ROLES_KEY = 'required_roles';

export const Roles = (...roles: UserRole[]) =>
  SetMetadata(REQUIRED_ROLES_KEY, roles);
