import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiNotFoundResponse, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CreateHotelDto } from './dto/create-hotel.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { SearchHotelsDto } from './dto/search-hotels.dto';
import { UpdateHotelDto } from './dto/update-hotel.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto';
import { BlockRoomDatesDto } from './dto/block-room-dates.dto';
import { HotelsService } from './hotels.service';
import { HotelReviewDto, UpdateHotelReviewDto } from './dto/hotel-review.dto';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, Matches, Max, Min } from 'class-validator';

class ReviewPageQuery { @Type(()=>Number) @IsInt() @Min(1) page=1; @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; }
class HotelRoomsQuery { @ApiPropertyOptional({default:1,minimum:1}) @Type(()=>Number) @IsInt() @Min(1) page=1; @ApiPropertyOptional({default:10,minimum:1,maximum:10}) @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; @ApiPropertyOptional({example:'2027-05-10',description:'Supply with checkOut to filter available rooms.'}) @IsOptional() @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkIn?:string; @ApiPropertyOptional({example:'2027-05-13'}) @IsOptional() @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkOut?:string; @ApiPropertyOptional({minimum:1,default:1}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) guests=1; @ApiPropertyOptional({minimum:1,maximum:10,default:1}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10) rooms=1; }
class RoomStatusQuery { @ApiPropertyOptional({default:1,minimum:1}) @Type(()=>Number) @IsInt() @Min(1) page=1; @ApiPropertyOptional({default:10,minimum:1,maximum:10}) @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; @ApiPropertyOptional({required:true,example:'2027-05-10'}) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkIn!:string; @ApiPropertyOptional({required:true,example:'2027-05-13'}) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkOut!:string; }

@ApiTags('hotels')
@Controller('hotels')
export class HotelsController {
  constructor(private readonly hotels: HotelsService) {}
  @Get('search') @ApiOperation({ summary: '[HTL-11, HTL-12] Search hotels with date availability, guests, price and sort' }) search(@Query() query: SearchHotelsDto) { return this.hotels.search(query); }
  @Get(':hotelId') @ApiOperation({ summary: '[HTL-02] Get the public profile of an active hotel: photos, amenities, check-in/out times, cancellation policy and rating' }) @ApiNotFoundResponse({ description: 'Hotel not found or not active.' }) hotel(@Param('hotelId') hotelId: string) { return this.hotels.getPublicHotel(hotelId); }
  @Get(':hotelId/rooms') @ApiOperation({ summary: '[HTL-02, HTL-15, GEN-05] Get hotel details and ten active rooms per page, optionally available for a date range' }) rooms(@Param('hotelId') hotelId: string,@Query()query:HotelRoomsQuery) { return this.hotels.listHotelRooms(hotelId,query.page,query.limit,query); }
  @Get(':hotelId/reviews') @ApiOperation({summary:'[HTL-02, HTL-24] List newest hotel reviews and ratings'}) reviews(@Param('hotelId')hotelId:string,@Query()query:ReviewPageQuery){return this.hotels.listReviews(hotelId,query.page,query.limit);}
  @Get(':hotelId/manage') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN,UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({summary:'[HTL-01, HTL-03, HTL-05, HTL-09, HTL-10] The hotel moderator’s own hotel with every room, active and inactive'}) manage(@Param('hotelId')hotelId:string,@CurrentUser()user:AuthenticatedUser){return this.hotels.manage(hotelId,user);}
  @Get(':hotelId/rooms/status') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN,UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({summary:'[HTL-08, GEN-05] View per-day room availability, ten rooms per page'}) roomStatus(@Param('hotelId')hotelId:string,@Query()query:RoomStatusQuery,@CurrentUser()actor:AuthenticatedUser){return this.hotels.roomStatus(hotelId,query.checkIn,query.checkOut,actor,query.page,query.limit);}
  @Post(':hotelId/reviews') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[HTL-23] Review a completed hotel reservation'}) createReview(@CurrentUser()user:AuthenticatedUser,@Param('hotelId')hotelId:string,@Body()dto:HotelReviewDto){return this.hotels.createReview(user.id,hotelId,dto);}
  @Get('reviews/booking/:bookingId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[HTL-23] Get your review for one of your reservations (null if none)'}) reviewForBooking(@CurrentUser()user:AuthenticatedUser,@Param('bookingId')bookingId:string){return this.hotels.reviewForBooking(user.id,bookingId);}
  @Patch('reviews/:reviewId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') updateReview(@CurrentUser()user:AuthenticatedUser,@Param('reviewId')id:string,@Body()dto:UpdateHotelReviewDto){return this.hotels.updateReview(user.id,id,dto);}
  @Delete('reviews/:reviewId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') deleteReview(@CurrentUser()user:AuthenticatedUser,@Param('reviewId')id:string){return this.hotels.deleteReview(user.id,id);}
  @Post() @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-01] Admin creates a hotel profile' }) createHotel(@Body() dto: CreateHotelDto) { return this.hotels.createHotel(dto); }
  @Post(':hotelId/rooms') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-03, HTL-04] Create a room and non-overlapping availability ranges' }) createRoom(@Param('hotelId') hotelId: string, @Body() dto: CreateRoomDto, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.createRoom(hotelId, dto, actor); }
  @Patch(':hotelId') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-01] Update an owned hotel profile' }) updateHotel(@Param('hotelId') hotelId: string, @Body() dto: UpdateHotelDto, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.updateHotel(hotelId, dto, actor); }
  @Patch(':hotelId/rooms/:roomId') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-05, HTL-08] Update an owned room and its status/availability' }) updateRoom(@Param('roomId') roomId: string, @Body() dto: UpdateRoomDto, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.updateRoom(roomId, dto, actor); }
  @Patch(':hotelId/rooms/:roomId/status') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-06] Activate/deactivate a room only when no active reservation overlaps' }) updateRoomStatus(@Param('hotelId') hotelId: string, @Param('roomId') roomId: string, @Body() dto: UpdateRoomStatusDto, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.setRoomStatus(hotelId, roomId, dto.status, actor); }
  @Post(':hotelId/rooms/:roomId/blocks') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-06] Block available room dates' }) blockRoomDates(@Param('hotelId') hotelId: string, @Param('roomId') roomId: string, @Body() dto: BlockRoomDatesDto, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.blockRoomDates(hotelId, roomId, dto, actor); }
  @Delete(':hotelId/rooms/:roomId/blocks') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-06] Remove a block from room dates (startDate inclusive, endDate exclusive)' }) unblockRoomDates(@Param('hotelId') hotelId: string, @Param('roomId') roomId: string, @Query() dto: BlockRoomDatesDto, @CurrentUser() user: AuthenticatedUser) { return this.hotels.unblockRoomDates(hotelId, roomId, dto, user); }
  @Delete(':hotelId/rooms/:roomId') @UseGuards(AuthGuard, RolesGuard) @Roles(UserRole.ADMIN, UserRole.MODERATOR) @ApiCookieAuth('access_token') @ApiOperation({ summary: '[HTL-06] Delete a room only if it has no reservation history' }) deleteRoom(@Param('hotelId') hotelId: string, @Param('roomId') roomId: string, @CurrentUser() actor: AuthenticatedUser) { return this.hotels.deleteRoom(hotelId, roomId, actor); }
}
