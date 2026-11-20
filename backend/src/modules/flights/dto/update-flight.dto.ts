import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsOptional, IsString, Matches, ValidateNested } from 'class-validator';
import { FlightCabinDto } from './flight-cabin.dto';

export class UpdateFlightDto {
  @ApiPropertyOptional({ example: '2027-06-20T09:30' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  departureLocalDateTime?: string;

  @ApiPropertyOptional({ example: '2027-06-20T14:00' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  arrivalLocalDateTime?: string;

  @ApiPropertyOptional({ type: [FlightCabinDto], minItems: 1, maxItems: 4 })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique((cabin: FlightCabinDto) => cabin.category)
  @ValidateNested({ each: true })
  @Type(() => FlightCabinDto)
  cabins?: FlightCabinDto[];
}
