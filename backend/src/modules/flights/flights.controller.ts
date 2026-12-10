import { Body, Controller, Get, Header, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { BookingsService } from '../bookings/bookings.service';
import { FlightBookingsQueryDto } from '../bookings/dto/list-bookings.dto';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateFlightDto } from './dto/create-flight.dto';
import { SearchFlightsDto } from './dto/search-flights.dto';
import { UpdateFlightDto } from './dto/update-flight.dto';
import { FlightsService } from './flights.service';
import { CancelFlightDto } from './dto/cancel-flight.dto';
import { MyFlightsQueryDto } from './dto/my-flights.dto';

@ApiTags('flights')
@Controller('flights')
export class FlightsController {
  constructor(private readonly flights: FlightsService, private readonly bookingsService: BookingsService) {}

  @Get('search')
  @ApiOperation({ summary: '[FLT-11, FLT-15] Search scheduled flights' })
  @ApiOkResponse({ description: 'Matching flights with available cabins and prices.' })
  search(@Query() query: SearchFlightsDto) {
    return this.flights.search(query);
  }

  @Get('mine')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-03, FLT-05, FLT-29] List the airline moderator’s own flights, ten per page', description: 'Upcoming flights first (by departure), then past ones. Optional status filter: Scheduled, Departed or Cancelled. Each flight has local times, cabins with seats booked, held and remaining, and whether it can still be edited.' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The account is not an airline moderator.' })
  mine(@Query() query: MyFlightsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.flights.listMine(actor, query);
  }

  @Get('mine/:flightId')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-05] View one of the airline moderator’s own flights with its editable values' })
  @ApiNotFoundResponse({ description: 'The flight does not exist or belongs to another airline.' })
  mineOne(@Param('flightId') flightId: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.flights.getMine(flightId, actor);
  }

  @Get(':flightId')
  @ApiOperation({ summary: '[FLT-17] Get flight details and cabin availability' })
  @ApiNotFoundResponse({ description: 'Flight not found.' })
  details(@Param('flightId') flightId: string) {
    return this.flights.findDetailed(flightId);
  }

  @Post()
  @ApiCookieAuth('access_token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-03, FLT-04] Create a scheduled flight and cabin categories' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The account is not linked to an active airline.' })
  create(
    @Body() dto: CreateFlightDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.flights.create(dto, actor);
  }

  @Patch(':flightId')
  @ApiCookieAuth('access_token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-05] Edit times or cabin values on an owned scheduled flight' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The flight is not owned by the active airline.' })
  @ApiNotFoundResponse({ description: 'Scheduled flight not found.' })
  update(
    @Param('flightId') flightId: string,
    @Body() dto: UpdateFlightDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.flights.update(flightId, dto, actor);
  }

  @Get(':flightId/bookings')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.MODERATOR)
  @ApiOperation({
    summary: '[FLT-29] View bookings and seats remaining for an owned flight',
    description: 'For the airline moderator who owns the flight. Returns the flight with seat count, booked, held and remaining seats per cabin, and its Confirmed, Completed and Cancelled bookings (reference, status, cabin, seats, passenger names), newest first, ten per page, with a count per status. Round-trip bookings show the cabin and seats of the segment on this flight.',
  })
  @ApiOkResponse({ description: 'Flight seat summary and paginated bookings.' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The account is not an airline moderator.' })
  @ApiNotFoundResponse({ description: 'The flight does not exist or belongs to another airline.' })
  bookings(@Param('flightId') flightId: string, @Query() query: FlightBookingsQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.flights.bookingsForModerator(flightId, actor, query);
  }

  @Get(':flightId/passengers/export')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.MODERATOR)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="flight-passengers.csv"')
  @ApiProduces('text/csv')
  @ApiOperation({ summary: '[FLT-29] Export the passenger list of an owned flight as CSV' })
  @ApiOkResponse({ description: 'CSV with reference, passenger, cabin, passenger type, status and booking user.' })
  @ApiNotFoundResponse({ description: 'The flight does not exist or belongs to another airline.' })
  exportPassengers(@Param('flightId') flightId: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.bookingsService.flightPassengerCsv(actor, flightId);
  }

  @Post(':flightId/cancel')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.MODERATOR)
  @ApiOperation({summary:'[FLT-06, PAY-03] Cancel an owned scheduled flight, release pending seats and refund confirmed bookings'})
  cancel(@Param('flightId')flightId:string,@Body()dto:CancelFlightDto,@CurrentUser()actor:AuthenticatedUser){return this.flights.cancel(flightId,actor,dto.confirm);}
}
