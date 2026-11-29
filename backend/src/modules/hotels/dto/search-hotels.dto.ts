import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, IsString, Max, Min, Length } from 'class-validator';
import { Type } from 'class-transformer';
import { IsCityCode } from '../../reference-data/city-code';

export class SearchHotelsDto {
  @IsCityCode({ optional: true }) cityCode?: string;
  @ApiProperty({ required: false, example: 'EG' }) @IsOptional() @IsString() @Length(2, 2) countryCode?: string;
  @ApiProperty({ example: '2027-05-10' }) @IsDateString() checkIn!: string;
  @ApiProperty({ example: '2027-05-13' }) @IsDateString() checkOut!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) guests!: number;
  @ApiProperty({ required: false, default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10) rooms = 1;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @Min(0) minPrice?: number;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Number) @Min(0) maxPrice?: number;
  @ApiProperty({ required: false, minimum: 1, maximum: 5 }) @IsOptional() @Type(() => Number) @Min(1) @Max(5) minRating?: number;
  @ApiProperty({ required: false, enum: ['price', 'rating'] }) @IsOptional() @IsString() sort?: 'price' | 'rating';
}
