import { Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { ListNotificationsDto } from './dto/list-notifications.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: '[GEN-01] List the current user notifications' })
  @ApiOkResponse({ description: 'Paginated notifications and unread count.' })
  @ApiUnauthorizedResponse({ description: 'A valid login session is required.' })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListNotificationsDto,
  ) {
    return this.notifications.listForUser(user.id, query.page, query.limit);
  }

  @Get('unread-count')
  @ApiOperation({ summary: "[GEN-01] Get the current user's unread notification count" })
  @ApiOkResponse({ description: 'Unread notification count.' })
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.unreadCount(user.id).then((count) => ({ count }));
  }

  @Patch('read-all')
  @ApiOperation({ summary: '[GEN-01] Mark all current user notifications as read' })
  @ApiOkResponse({ description: 'Notifications marked as read.' })
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user.id);
  }

  @Patch(':notificationId/read')
  @ApiOperation({ summary: '[GEN-01] Mark one current user notification as read' })
  @ApiOkResponse({ description: 'Notification marked as read.' })
  @ApiNotFoundResponse({ description: 'Notification not found.' })
  async markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('notificationId') notificationId: string,
  ) {
    await this.notifications.markRead(user.id, notificationId);
    return { status: 'ok' as const };
  }
}
