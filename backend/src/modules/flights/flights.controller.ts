import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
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

@ApiTags('flights')
@Controller('flights')
export class FlightsController {
  constructor(private readonly flights: FlightsService) {}

  @Get('search')
  @ApiOperation({ summary: '[FLT-11, FLT-15] Search scheduled flights' })
  @ApiOkResponse({ description: 'Matching flights with available cabins and prices.' })
  search(@Query() query: SearchFlightsDto) {
    return this.flights.search(query);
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

  @Post(':flightId/cancel')
  @ApiCookieAuth('access_token') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.MODERATOR)
  @ApiOperation({summary:'[FLT-06, PAY-03] Cancel an owned scheduled flight, release pending seats and refund confirmed bookings'})
  cancel(@Param('flightId')flightId:string,@Body()dto:CancelFlightDto,@CurrentUser()actor:AuthenticatedUser){return this.flights.cancel(flightId,actor,dto.confirm);}
}
