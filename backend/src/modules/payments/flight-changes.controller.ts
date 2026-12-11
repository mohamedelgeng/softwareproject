import { Body, Controller, Param, Patch, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { ChangeFlightDto } from '../bookings/dto/flight-change.dto';
import { PaymentsService } from './payments.service';

/** FLT-27 lives beside payments because a change may take a payment or create a refund. */
@ApiTags('bookings')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard, RolesGuard)
@Controller('bookings')
export class FlightChangesController {
  constructor(private readonly payments: PaymentsService) {}

  @Patch(':bookingId/change-flight') @Roles(UserRole.USER)
  @ApiOperation({ summary: '[FLT-27] Move a confirmed flight booking to another flight on the same route and cabin, paying or refunding the fare difference' })
  changeFlight(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string, @Body() dto: ChangeFlightDto) {
    return this.payments.changeFlight(user.id, id, dto);
  }
}
