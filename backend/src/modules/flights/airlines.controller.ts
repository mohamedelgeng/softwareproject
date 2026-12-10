import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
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
import { CreateAirlineDto } from './dto/create-airline.dto';
import { UpdateAirlineDto } from './dto/update-airline.dto';
import { AirlinesService } from './airlines.service';

@ApiTags('airlines')
@Controller('airlines')
export class AirlinesController {
  constructor(private readonly airlines: AirlinesService) {}

  @Post()
  @ApiCookieAuth('access_token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: '[FLT-01] Create an airline profile as an administrator' })
  @ApiUnauthorizedResponse({ description: 'A valid administrator session is required.' })
  @ApiForbiddenResponse({ description: 'Only administrators may create airlines.' })
  create(@Body() dto: CreateAirlineDto) {
    return this.airlines.create(dto);
  }

  @Get('me')
  @ApiCookieAuth('access_token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-01, FLT-08, FLT-09] View the moderator’s airline profile and policies' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The account is not linked to an airline.' })
  async getMine(@CurrentUser() actor: AuthenticatedUser) {
    return this.airlines.toPublic(await this.airlines.requireModeratorAirline(actor));
  }

  @Patch('me')
  @ApiCookieAuth('access_token')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.MODERATOR)
  @ApiOperation({ summary: '[FLT-01, FLT-08, FLT-09] Edit the moderator’s airline profile and policies' })
  @ApiUnauthorizedResponse({ description: 'A valid airline moderator session is required.' })
  @ApiForbiddenResponse({ description: 'The account is not linked to an airline.' })
  updateMine(
    @Body() dto: UpdateAirlineDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.airlines.updateOwn(dto, actor);
  }
}
