import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min, Matches } from 'class-validator';
import { ItineraryVisibility } from '../schemas/itinerary.schema';
import { IsCityCode } from '../../reference-data/city-code';

export class CreateItineraryDto {
  @ApiProperty({ maxLength: 100 }) @IsString() @MaxLength(100) title!: string;
  @ApiProperty({ type: [String], example: ['EG'] }) @IsArray() @ArrayMinSize(1) @IsString({ each: true }) countryCodes!: string[];
  @ApiProperty({ example: '2027-06-01' }) @IsDateString() startDate!: string;
}
export class UpdateItineraryDto {
  @ApiPropertyOptional({ maxLength: 100 }) @IsOptional() @IsString() @MaxLength(100) title?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMinSize(1) @IsString({ each: true }) countryCodes?: string[];
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional({ enum: ItineraryVisibility }) @IsOptional() @IsEnum(ItineraryVisibility) visibility?: ItineraryVisibility;
}
export class DayDto { @IsCityCode() cityCode!: string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string; }
export class EditDayDto { @IsCityCode({ optional: true }) cityCode?: string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) notes?: string; }
export class MoveDayDto { @ApiProperty({ minimum: 1 }) @Type(() => Number) @IsInt() @Min(1) position!: number; }
export class ActivityDto { @ApiProperty() @IsString() @MaxLength(100) name!: string; @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) description?: string; @ApiPropertyOptional({example:'14:30',description:'24-hour local time in HH:mm format.'}) @IsOptional() @IsString() @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) time?: string; @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() @Min(0) cost?: number; @ApiPropertyOptional() @IsOptional() @IsString() @Length(3,3) currency?: string; @ApiPropertyOptional({type:[String],maxItems:5}) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i, {each:true}) images?:string[]; }
export class UpdateActivityDto extends PartialType(ActivityDto) {}
export class BudgetDto { @ApiProperty({ enum: ['food','accommodation','transport','activities'] }) @IsIn(['food','accommodation','transport','activities']) category!: string; @ApiProperty() @IsString() @MaxLength(100) description!: string; @ApiProperty({ minimum: 0 }) @Type(() => Number) @IsNumber() @Min(0) amount!: number; @ApiProperty() @IsString() @Length(3,3) currency!: string; }
export class UpdateBudgetDto extends PartialType(BudgetDto) {}
export class TransportDto { @ApiProperty() @IsString() @MaxLength(80) mode!: string; @IsCityCode({ description: 'City ID the transport leaves from, e.g. cairo.' }) fromCityCode!: string; @IsCityCode({ description: 'City ID the transport arrives in, e.g. dubai.' }) toCityCode!: string; @ApiProperty({ minimum: 0 }) @Type(() => Number) @IsNumber() @Min(0) amount!: number; @ApiProperty() @IsString() @Length(3,3) currency!: string; }
export class UpdateTransportDto extends PartialType(TransportDto) {}
export class SearchItinerariesDto { @ApiPropertyOptional() @IsOptional() @IsString() keyword?: string; @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) minDays?: number; @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(60) maxDays?: number; @ApiPropertyOptional() @IsOptional() @IsString() countryCode?: string; @IsCityCode({ optional: true }) cityCode?: string; @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1; @ApiPropertyOptional({ default: 10, maximum: 10 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10; }
export class ItineraryHotelSearchDto { @ApiProperty({minimum:1}) @Type(()=>Number) @IsInt() @Min(1) guests!:number; @ApiPropertyOptional({minimum:1,maximum:10,default:1}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10) rooms=1; }
export class ItineraryFlightSearchDto { @ApiProperty({example:'CAI'}) @IsString() @Matches(/^[A-Za-z]{3}$/) originAirportCode!:string; @ApiPropertyOptional({default:false}) @IsOptional() @Transform(({value})=>value===true||value==='true') @IsBoolean() roundTrip=false; }
