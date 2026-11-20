import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsInt, IsNumber, IsString, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class RoomAvailabilityDto {
  @ApiProperty({ example: '2027-05-01' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @ApiProperty({ example: '2027-05-31' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
  @ApiProperty() @IsNumber() @Min(0.01) nightlyPrice!: number;
  @ApiProperty() @IsInt() @Min(1) availableRooms!: number;
}

export class CreateRoomDto {
  @ApiProperty() @IsString() @MaxLength(100) name!: string;
  @ApiProperty() @IsString() @MaxLength(80) type!: string;
  @ApiProperty() @IsInt() @Min(1) beds!: number;
  @ApiProperty() @IsInt() @Min(1) capacity!: number;
  @ApiProperty() @IsInt() @Min(1) roomCount!: number;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) amenities!: string[];
  @ApiProperty({ type: [RoomAvailabilityDto] }) @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => RoomAvailabilityDto) availability!: RoomAvailabilityDto[];
}
