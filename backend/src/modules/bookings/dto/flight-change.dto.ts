import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsMongoId, IsNumber, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { IsTrue } from '../../../common/validators/is-true.validator';

/** FLT-28: choose one passenger's seat on one flight of the booking. */
export class AssignSeatDto {
  @ApiProperty({ description: '0 for the outbound flight, 1 for the return flight of a round trip.' })
  @Type(() => Number) @IsInt() @Min(0) @Max(1) segmentIndex!: number;
  @ApiProperty({ description: 'Position of the passenger on the booking, from 0.' })
  @Type(() => Number) @IsInt() @Min(0) @Max(20) passengerIndex!: number;
  @ApiProperty({ example: '12A' })
  @IsString() @Matches(/^\d{1,3}[A-Fa-f]$/, { message: 'Enter a seat such as 12A.' }) seat!: string;
}

/** FLT-27: flights a booking leg can move to, optionally on one local departure date. */
export class ChangeOptionsQueryDto {
  @ApiPropertyOptional({ description: '0 for the outbound flight, 1 for the return flight.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1) segment = 0;
  @ApiPropertyOptional({ example: '2026-12-20' })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be YYYY-MM-DD.' }) date?: string;
}

/** FLT-27: move a booking leg to another flight after reviewing the fare difference. */
export class ChangeFlightDto {
  @ApiPropertyOptional({ description: '0 for the outbound flight, 1 for the return flight.' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(1) segmentIndex = 0;
  @ApiProperty() @IsMongoId() flightId!: string;
  @ApiProperty({ description: 'The fare difference the traveller was shown (new minus old). The change is refused if it has moved since.' })
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) expectedDifference!: number;
  @ApiProperty({ description: 'Set true only after the traveller has confirmed the change.' })
  @IsBoolean() @IsTrue() confirmChange!: boolean;
}
