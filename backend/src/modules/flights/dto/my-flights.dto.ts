import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { FlightStatus } from '../schemas/flight.schema';

/** FLT-03/FLT-29: the airline moderator's own flights, ten per page (GEN-05). */
export class MyFlightsQueryDto {
  @ApiPropertyOptional({ enum: FlightStatus }) @IsOptional() @IsEnum(FlightStatus) status?: FlightStatus;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 10, maximum: 10 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
}
