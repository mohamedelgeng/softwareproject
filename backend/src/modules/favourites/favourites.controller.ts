import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { FavouriteTargetDto, ListFavouritesDto } from './favourites.dto';
import { FavouritesService } from './favourites.service';

@ApiTags('favourites')
@ApiCookieAuth('access_token')
@UseGuards(AuthGuard, RolesGuard)
@Roles(UserRole.USER)
@Controller('favourites')
export class FavouritesController {
  constructor(private readonly favourites: FavouritesService) {}

  @Get() @ApiOperation({ summary: '[BON-02] List saved hotels and public itineraries, newest first' })
  list(@CurrentUser() user: AuthenticatedUser, @Query() q: ListFavouritesDto) { return this.favourites.list(user.id, q.type, q.page, q.limit); }

  @Get(':targetType/:targetId') @ApiOperation({ summary: '[BON-02] Whether one hotel or itinerary is saved' })
  status(@CurrentUser() user: AuthenticatedUser, @Param() p: FavouriteTargetDto) { return this.favourites.isSaved(user.id, p.targetType, p.targetId); }

  @Post() @HttpCode(200) @ApiOperation({ summary: '[BON-02] Save a hotel or a public itinerary' })
  add(@CurrentUser() user: AuthenticatedUser, @Body() dto: FavouriteTargetDto) { return this.favourites.add(user.id, dto.targetType, dto.targetId); }

  @Delete(':targetType/:targetId') @ApiOperation({ summary: '[BON-02] Remove a saved hotel or itinerary' })
  remove(@CurrentUser() user: AuthenticatedUser, @Param() p: FavouriteTargetDto) { return this.favourites.remove(user.id, p.targetType, p.targetId); }
}
