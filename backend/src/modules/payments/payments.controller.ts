import { BadRequestException, Body, Controller, Headers, Post, RawBodyRequest, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { UserRole } from '../accounts/schemas/user.schema';
import { CreatePaymentIntentDto } from './dto/create-payment-intent.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';
import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Post('intents') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token')
  @ApiOperation({ summary: '[PAY-01] Create a Stripe test-mode PaymentIntent for a pending booking' })
  createIntent(@Body() dto: CreatePaymentIntentDto, @CurrentUser() user: AuthenticatedUser) { return this.payments.createIntent(user.id, dto.bookingId); }

  @Post('refunds') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token')
  @ApiOperation({ summary: '[FLT-26, HTL-21, PAY-03] Cancel a confirmed booking after confirming the displayed refund amount' })
  cancelBooking(@Body() dto: CancelBookingDto, @CurrentUser() user: AuthenticatedUser) { return this.payments.cancelBooking(user.id, dto.bookingId); }

  @Post('webhook') @ApiOperation({ summary: '[PAY-01] Confirm bookings from signed Stripe webhook events' })
  webhook(@Req() request: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    if (!request.rawBody) throw new BadRequestException('Stripe signature verification requires a raw request body.');
    return this.payments.handleWebhook(request.rawBody, signature);
  }
}
