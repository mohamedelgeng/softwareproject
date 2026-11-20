import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayUnique, IsArray, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class CancellationTierDto {
  @ApiProperty() @IsInt() @Min(0) daysBeforeCheckIn!: number;
  @ApiProperty() @IsNumber() @Min(0) @Max(100) refundPercentage!: number;
}

export class CreateHotelDto {
  @ApiProperty() @IsString() @MaxLength(160) name!: string;
  @ApiProperty() @IsString() @MaxLength(3000) description!: string;
  @ApiProperty({ example: 'CAI' }) @IsString() @Matches(/^[A-Z0-9_-]{2,12}$/i) cityCode!: string;
  @ApiProperty({ example: 'EG' }) @IsString() @Matches(/^[A-Z]{2}$/i) countryCode!: string;
  @ApiProperty() @IsString() @MaxLength(500) address!: string;
  @ApiProperty({ minimum: 1, maximum: 5 }) @IsInt() @Min(1) @Max(5) starClass!: number;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ArrayUnique() @IsString({ each: true }) amenities?: string[];
  @ApiPropertyOptional({ type: [String], description: 'JPG/PNG server upload paths returned by the media upload endpoint.' }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i, { each: true }) imageUrls?: string[];
  @ApiPropertyOptional({ example: '15:00' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) checkInTime?: string;
  @ApiPropertyOptional({ example: '11:00' }) @IsOptional() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) checkOutTime?: string;
  @ApiPropertyOptional({ type: [CancellationTierDto] }) @IsOptional() @IsArray() @ArrayUnique((tier: CancellationTierDto) => tier.daysBeforeCheckIn) @ValidateNested({ each: true }) @Type(() => CancellationTierDto) cancellationTiers?: CancellationTierDto[];
}
