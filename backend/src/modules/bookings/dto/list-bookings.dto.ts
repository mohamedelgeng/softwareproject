import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { BookingStatus, BookingType } from '../schemas/booking.schema';
export class ListBookingsDto {
  @Type(() => Number) @IsInt() @Min(1) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
}
export class AdminListBookingsDto extends ListBookingsDto {
  @ApiPropertyOptional({ enum: BookingType }) @IsOptional() @IsEnum(BookingType) type?: BookingType;
  @ApiPropertyOptional({ enum: BookingStatus }) @IsOptional() @IsEnum(BookingStatus) status?: BookingStatus;
  @ApiPropertyOptional({ example: '2027-01-01' }) @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional({ example: '2027-12-31' }) @IsOptional() @IsDateString() to?: string;
}
