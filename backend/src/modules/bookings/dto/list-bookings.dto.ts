import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { BookingStatus, BookingType } from '../schemas/booking.schema';
export class ListBookingsDto {
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
}
/** HTL-22/FLT-29: the moderator's provider bookings, optionally one status. */
export class ProviderBookingsQueryDto extends ListBookingsDto {
  @IsOptional() @IsEnum(BookingStatus) status?: BookingStatus;
}
/** Booking statuses an airline moderator sees for a flight (FLT-29); holds and expired holds are not bookings yet. */
export const FLIGHT_BOOKING_VISIBLE_STATUSES = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED] as const;
export class FlightBookingsQueryDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 10 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
  @ApiPropertyOptional({ enum: FLIGHT_BOOKING_VISIBLE_STATUSES, description: 'Only bookings with this status. Default: all of Confirmed, Completed and Cancelled.' })
  @IsOptional() @IsIn(FLIGHT_BOOKING_VISIBLE_STATUSES as unknown as string[]) status?: BookingStatus;
}
export class AdminListBookingsDto extends ListBookingsDto {
  @ApiPropertyOptional({ enum: BookingType }) @IsOptional() @IsEnum(BookingType) type?: BookingType;
  @ApiPropertyOptional({ enum: BookingStatus }) @IsOptional() @IsEnum(BookingStatus) status?: BookingStatus;
  @ApiPropertyOptional({ example: '2027-01-01' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ example: '2027-12-31' }) @IsOptional() @IsDateString() to?: string;
}
