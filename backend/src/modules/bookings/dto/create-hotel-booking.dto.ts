import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsDateString, IsInt, IsMongoId, IsOptional, IsString, Matches, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class RoomOccupancyDto {
  @ApiProperty({ minimum: 0 }) @Type(() => Number) @IsInt() @Min(0) adults!: number;
  @ApiProperty({ minimum: 0 }) @Type(() => Number) @IsInt() @Min(0) children!: number;
}

class HotelBookingItemDto {
  @ApiProperty() @IsMongoId() roomId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(10) rooms!: number;
  @ApiProperty({ type: [RoomOccupancyDto], required: false, description: 'One adult/child allocation per requested room. If omitted, adults and children are distributed automatically.' }) @IsOptional() @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => RoomOccupancyDto) occupancies?: RoomOccupancyDto[];
  @ApiProperty({ required: false, minimum: 0 }) @ValidateIf((item) => !item.occupancies) @Type(() => Number) @IsInt() @Min(0) adults?: number;
  @ApiProperty({ required: false, minimum: 0 }) @ValidateIf((item) => !item.occupancies) @Type(() => Number) @IsInt() @Min(0) children?: number;
}

export class CreateHotelBookingDto {
  @ApiProperty() @IsMongoId() hotelId!: string;
  @ApiProperty({ example: '2027-05-10' }) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkIn!: string;
  @ApiProperty({ example: '2027-05-13' }) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) checkOut!: string;
  @ApiProperty({ type: [HotelBookingItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayUnique((room: HotelBookingItemDto) => room.roomId) @ValidateNested({ each: true }) @Type(() => HotelBookingItemDto) rooms!: HotelBookingItemDto[];
  @ApiProperty({ description: 'Must be true to acknowledge the hotel policy snapshot.' }) @IsBoolean() acceptPolicies!: boolean;
}
