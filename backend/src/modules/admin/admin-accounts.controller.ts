import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AccountsService } from '../accounts/accounts.service';
import { UserRole, UserStatus } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthService } from '../auth/auth.service';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { NotificationType } from '../notifications/schemas/notification.schema';
import { NotificationsService } from '../notifications/notifications.service';
import { AdminAuditService } from './admin-audit.service';
import { ListAccountsDto } from './dto/list-accounts.dto';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { SetTemporaryPasswordDto } from './dto/set-temporary-password.dto';
import { AdminAuditAction } from './schemas/admin-audit-event.schema';
import { CreateModeratorDto } from './dto/create-moderator.dto';
import { HotelsService } from '../hotels/hotels.service';
import { AirlinesService } from '../flights/airlines.service';
import { MailService } from '../mail/mail.service';
import { UpdateProviderStatusDto } from './dto/update-provider-status.dto';
import { HotelStatus } from '../hotels/schemas/hotel.schema';
import { AirlineStatus } from '../flights/schemas/airline.schema';
import { BookingsService } from '../bookings/bookings.service';
import { AdminProvidersService } from './admin-providers.service';

@ApiTags('admin')
@ApiCookieAuth('access_token')
@Controller('admin/accounts')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminAccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly audit: AdminAuditService,
    private readonly auth: AuthService,
    private readonly notifications: NotificationsService,
    private readonly hotels: HotelsService,
    private readonly airlines: AirlinesService,
    private readonly bookings: BookingsService,
    private readonly providers: AdminProvidersService,
    private readonly mail: MailService,
  ) {}

  @Post('moderators')
  @ApiOperation({ summary: '[ACC-13] Create a hotel or airline moderator with a temporary password' })
  async createModerator(@Body() dto: CreateModeratorDto) {
    const provider = dto.providerType === 'airline' ? await this.airlines.ensureAvailableForModerator(dto.providerId) : await this.hotels.requireActiveHotel(dto.providerId);
    const account = await this.accounts.createModerator(dto);
    try {
      if (dto.providerType === 'hotel') await this.hotels.assignModerator(dto.providerId, account.id);
      else await this.airlines.assignModerator(dto.providerId, account.id);
    } catch (error) {
      await this.accounts.removeUnassignedModerator(account.id, dto.providerType, dto.providerId);
      throw error;
    }
    // GEN-01-B: moderator invitation. The temporary password must be changed at first sign-in (ACC-13).
    void this.mail.send({
      to: account.email,
      subject: `You're invited to manage ${provider.name} on Trip Planner`,
      greeting: `Hello ${account.name.split(' ')[0]},`,
      paragraphs: [
        `An administrator created a ${dto.providerType} moderator account for you. You will manage ${provider.name}: ${dto.providerType === 'hotel' ? 'rooms, availability, prices and reservations' : 'flights, cabins, fares and passengers'}.`,
        `Sign in with this email address and the temporary password: ${dto.temporaryPassword}`,
        'You will be asked to choose your own password straight after signing in.',
      ],
      action: { label: 'Sign in', url: this.mail.appUrl('/login') },
      footnote: 'If you did not expect this invitation, you can ignore this email.',
    });
    return account;
  }

  @Patch(':accountId/moderator-status')
  @ApiOperation({ summary: '[ACC-15, GEN-07] Suspend or reactivate a moderator' })
  async updateModeratorStatus(@Param('accountId') accountId: string, @Body() dto: UpdateUserStatusDto, @CurrentUser() actor: AuthenticatedUser) {
    if (![UserStatus.ACTIVE, UserStatus.SUSPENDED].includes(dto.status)) throw new NotFoundException('Unsupported moderator status.');
    const result = await this.accounts.setModeratorStatus(accountId, dto.status as UserStatus.ACTIVE | UserStatus.SUSPENDED);
    if (result.changed) {
      const suspended = dto.status === UserStatus.SUSPENDED;
      await this.audit.recordUserStatusChange(actor.id, result.user.id, suspended ? AdminAuditAction.MODERATOR_SUSPENDED : AdminAuditAction.MODERATOR_REACTIVATED);
      await this.notifications.create({ recipientUserId: result.user.id, type: suspended ? NotificationType.ACCOUNT_SUSPENDED : NotificationType.ACCOUNT_REACTIVATED, title: suspended ? 'Moderator account suspended' : 'Moderator account reactivated', message: suspended ? 'An administrator has suspended your account.' : 'An administrator has reactivated your account.', entityType: 'account', entityId: result.user.id });
    }
    return result.user;
  }

  @Patch('providers/:providerType/:providerId/status')
  @ApiOperation({ summary: '[ACC-15, GEN-07] Deactivate or reactivate a hotel or airline' })
  async updateProviderStatus(@Param('providerType') providerType: string, @Param('providerId') providerId: string, @Body() dto: UpdateProviderStatusDto, @CurrentUser() actor: AuthenticatedUser) {
    const status = dto.status;
    const result = providerType === 'hotel'
      ? await this.hotels.setHotelStatus(providerId, status)
      : providerType === 'airline'
        ? await this.airlines.setAirlineStatus(providerId, status === HotelStatus.ACTIVE ? AirlineStatus.ACTIVE : AirlineStatus.DEACTIVATED)
        : (() => { throw new NotFoundException('Provider type must be hotel or airline.'); })();
    if (result.changed) {
      const deactivated = status === HotelStatus.DEACTIVATED;
      await this.audit.recordProviderStatusChange(actor.id, providerType as 'hotel' | 'airline', providerId, deactivated ? AdminAuditAction.PROVIDER_DEACTIVATED : AdminAuditAction.PROVIDER_REACTIVATED);
      if (result.moderatorUserId) await this.notifications.create({ recipientUserId: result.moderatorUserId, type: deactivated ? NotificationType.PROVIDER_SUSPENDED : NotificationType.PROVIDER_REACTIVATED, title: deactivated ? 'Provider deactivated' : 'Provider reactivated', message: deactivated ? 'An administrator deactivated this provider profile.' : 'An administrator reactivated this provider profile.', entityType: providerType, entityId: providerId });
      await this.bookings.notifyProviderStatusChange(providerType as 'hotel' | 'airline', providerId, !deactivated);
    }
    return { id: providerId, providerType, status: result.status };
  }

  @Get()
  @ApiOperation({
    summary: '[ACC-14] List accounts for administrators',
    description:
      'Returns a paginated account list. Search matches account name or email; role and status filters can be combined.',
  })
  @ApiOkResponse({ description: 'Paginated account list.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may list accounts.' })
  async listAccounts(@Query() query: ListAccountsDto) {
    const result = await this.accounts.listForAdmin(query);
    // Moderators also show the hotel or airline they manage (ACC-13).
    const linked = await this.providers.forModerators(result.items.filter((a) => a.role === UserRole.MODERATOR).map((a) => a.id));
    return { ...result, items: result.items.map((a) => ({ ...a, provider: linked.get(a.id) ?? null })) };
  }

  @Patch(':accountId/status')
  @ApiOperation({
    summary: '[ACC-16, GEN-07] Suspend or reactivate a registered user',
    description:
      'Changes only ordinary user accounts. Each actual status change is recorded in the admin audit log.',
  })
  @ApiParam({ name: 'accountId', description: 'Account ObjectId' })
  @ApiOkResponse({ description: 'Account status updated.' })
  @ApiNotFoundResponse({ description: 'Registered user account not found.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may change account status.' })
  @ApiResponse({
    status: 409,
    description: 'Account is deactivated or its status changed concurrently.',
  })
  async updateUserStatus(
    @Param('accountId') accountId: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    const result = await this.accounts.setRegisteredUserStatus(accountId, dto.status);
    if (result.changed) {
      await this.audit.recordUserStatusChange(
        actor.id,
        result.user.id,
        dto.status === UserStatus.SUSPENDED
          ? AdminAuditAction.USER_SUSPENDED
          : AdminAuditAction.USER_REACTIVATED,
      );
      const suspended = dto.status === UserStatus.SUSPENDED;
      await this.notifications.create({
        recipientUserId: result.user.id,
        type: suspended
          ? NotificationType.ACCOUNT_SUSPENDED
          : NotificationType.ACCOUNT_REACTIVATED,
        title: suspended ? 'Account suspended' : 'Account reactivated',
        message: suspended
          ? 'An administrator has suspended your account.'
          : 'An administrator has reactivated your account.',
        entityType: 'account',
        entityId: result.user.id,
      });
    }
    return result.user;
  }

  @Patch(':accountId/temporary-password')
  @ApiOperation({
    summary: '[ACC-07a] Reset a user or moderator password',
    description:
      'Sets a temporary password, requires it to be changed at the next login, and revokes existing sessions.',
  })
  @ApiParam({ name: 'accountId', description: 'Account ObjectId' })
  @ApiOkResponse({ description: 'Temporary password set; the account must change it after login.' })
  @ApiNotFoundResponse({ description: 'User or moderator account not found.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may reset passwords.' })
  async setTemporaryPassword(
    @Param('accountId') accountId: string,
    @Body() dto: SetTemporaryPasswordDto,
  ) {
    const user = await this.accounts.setTemporaryPassword(
      accountId,
      dto.temporaryPassword,
    );
    await this.auth.revokeAllSessionsForUser(user.id);
    return user;
  }
}
