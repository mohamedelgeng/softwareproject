import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { FlightCabinDto } from './flight-cabin.dto';

export class CreateFlightDto {
  @ApiProperty({ example: 'TP204', maxLength: 12 })
  @IsString()
  @MaxLength(12)
  @Matches(/^[A-Za-z0-9-]+$/)
  flightNumber!: string;

  @ApiProperty({ example: 'CAI', minLength: 3, maxLength: 3 })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  departureAirportCode!: string;

  @ApiProperty({ example: 'LHR', minLength: 3, maxLength: 3 })
  @IsString()
  @Matches(/^[A-Za-z]{3}$/)
  arrivalAirportCode!: string;

  @ApiProperty({ example: '2027-06-20T09:30', description: 'Local departure time at the departure airport.' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  departureLocalDateTime!: string;

  @ApiProperty({ example: '2027-06-20T14:00', description: 'Local arrival time at the arrival airport.' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  arrivalLocalDateTime!: string;

  @ApiProperty({ type: [FlightCabinDto], minItems: 1, maxItems: 4 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique((cabin: FlightCabinDto) => cabin.category)
  @ValidateNested({ each: true })
  @Type(() => FlightCabinDto)
  cabins!: FlightCabinDto[];
}
