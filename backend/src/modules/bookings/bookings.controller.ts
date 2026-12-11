import { Body, Controller, Get, Header, Param, Patch, Post, Query, Res, UseGuards } from '@nestjs/common';
import { Response } from 'express';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateHotelBookingDto } from './dto/create-hotel-booking.dto';
import { CreateFlightBookingDto } from './dto/create-flight-booking.dto';
import { AdminListBookingsDto, ListBookingsDto, ProviderBookingsQueryDto } from './dto/list-bookings.dto';
import { AssignSeatDto, ChangeOptionsQueryDto } from './dto/flight-change.dto';
import { BookingsService } from './bookings.service';

@ApiTags('bookings')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard, RolesGuard)
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}
  @Post('hotels') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({ summary: '[HTL-16, HTL-18, PAY-02] Reserve hotel rooms for ten minutes before payment' }) createHotelHold(@Body() dto: CreateHotelBookingDto, @CurrentUser() user: AuthenticatedUser) { return this.bookings.createHotelHold(user, dto); }
  @Post('flights') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({ summary: '[FLT-19, FLT-21, FLT-22, PAY-02] Hold flight seats for ten minutes after passenger and policy validation' }) createFlightHold(@Body() dto: CreateFlightBookingDto, @CurrentUser() user: AuthenticatedUser) { return this.bookings.createFlightHold(user, dto); }
  @Post('flights/round-trip') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({summary:'[FLT-12, FLT-19, FLT-22, PAY-02] Hold outbound and return seats together in one booking'}) createRoundTripHold(@Body()dto:CreateFlightBookingDto,@CurrentUser()user:AuthenticatedUser){return this.bookings.createFlightHold(user,dto,true);}
  @Get('me') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({ summary: "[HTL-20, FLT-25] List the signed-in user's bookings" }) listMine(@CurrentUser() user: AuthenticatedUser, @Query() query: ListBookingsDto) { return this.bookings.listMine(user.id, query.page, query.limit); }
  @Get(':bookingId/ticket.pdf') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[FLT-23] Download the confirmed flight booking e-ticket'}) async downloadTicket(@CurrentUser()user:AuthenticatedUser,@Param('bookingId')id:string,@Res()response:Response){const pdf=await this.bookings.flightTicketPdf(user.id,id);response.setHeader('Content-Type','application/pdf');response.setHeader('Content-Disposition',`attachment; filename="flight-ticket-${id}.pdf"`);response.send(pdf);}
  @Get('admin/all') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN) @ApiOperation({summary:'[ACC-17] Read-only paginated list of all flight and hotel bookings'}) listAll(@Query() query:AdminListBookingsDto){return this.bookings.listForAdmin(query);}
  @Get('provider/all') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.MODERATOR) @ApiOperation({summary:'[FLT-29, HTL-22] View bookings for the signed-in moderator provider'}) listProvider(@CurrentUser()user:AuthenticatedUser,@Query()query:ProviderBookingsQueryDto){return this.bookings.listForModerator(user,query.page,query.limit,query.status);}
  @Get('flights/:flightId/passengers.csv') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.MODERATOR) @Header('Content-Type','text/csv; charset=utf-8') @Header('Content-Disposition','attachment; filename="flight-passengers.csv"') @ApiOperation({summary:'[FLT-29] Export passenger list for an airline moderator flight'}) exportPassengers(@CurrentUser()user:AuthenticatedUser,@Param('flightId')id:string){return this.bookings.flightPassengerCsv(user,id);}
  @Get(':bookingId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({ summary: "Get one of the signed-in user's bookings" }) getMine(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string) { return this.bookings.findMine(user.id, id); }
  @Get(':bookingId/seats') @Roles(UserRole.USER) @ApiOperation({ summary: '[FLT-28] Seat map of each booked cabin and the seat of each passenger' }) seats(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string) { return this.bookings.seats(user.id, id); }
  @Patch(':bookingId/seat') @Roles(UserRole.USER) @ApiOperation({ summary: '[FLT-28] Choose or move the seat of a passenger on a confirmed flight booking' }) assignSeat(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string, @Body() dto: AssignSeatDto) { return this.bookings.assignSeat(user.id, id, dto); }
  @Get(':bookingId/change-options') @Roles(UserRole.USER) @ApiOperation({ summary: '[FLT-27] Other flights on the same route and cabin, with the fare difference' }) changeOptions(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string, @Query() query: ChangeOptionsQueryDto) { return this.bookings.changeOptions(user.id, id, query.segment, query.date); }
  @Get(':bookingId/cancellation-quote') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiOperation({ summary: '[FLT-26, HTL-21] Preview refund before cancelling a confirmed booking' }) cancellationQuote(@CurrentUser() user: AuthenticatedUser, @Param('bookingId') id: string) { return this.bookings.cancellationQuote(user.id, id); }
}
