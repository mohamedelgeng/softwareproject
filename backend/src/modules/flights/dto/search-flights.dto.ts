import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsDateString,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { CabinCategory } from '../schemas/flight.schema';

export enum FlightSortBy {
  PRICE = 'price',
  DURATION = 'duration',
  DEPARTURE = 'departure',
}

export class SearchFlightsDto {
  @ApiProperty({ example: 'CAI' })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  departureAirportCode!: string;

  @ApiProperty({ example: 'LHR' })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  arrivalAirportCode!: string;

  @ApiProperty({ example: '2027-06-20' })
  @IsString()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  departureDate!: string;

  @ApiPropertyOptional({example:'2027-06-25',description:'Return travel date; omit for one-way searches.'}) @IsOptional() @IsString() @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) returnDate?:string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 9, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(9)
  passengers = 1;

  @ApiPropertyOptional({ enum: CabinCategory })
  @IsOptional()
  @IsEnum(CabinCategory)
  cabin?: CabinCategory;

  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ enum: FlightSortBy, default: FlightSortBy.DEPARTURE })
  @IsOptional()
  @IsEnum(FlightSortBy)
  sortBy: FlightSortBy = FlightSortBy.DEPARTURE;

  @ApiPropertyOptional({ type:Number, minimum:1, default:1 }) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) page=1;
  @ApiPropertyOptional({ type:Number, minimum:1, maximum:10, default:10 }) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10;
}
