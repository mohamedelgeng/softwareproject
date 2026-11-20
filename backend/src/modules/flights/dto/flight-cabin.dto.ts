import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNumber, Min } from 'class-validator';
import { CabinCategory } from '../schemas/flight.schema';

export class FlightCabinDto {
  @ApiProperty({ enum: CabinCategory })
  @IsEnum(CabinCategory)
  category!: CabinCategory;

  @ApiProperty({ minimum: 1, example: 120 })
  @IsInt()
  @Min(1)
  seatCount!: number;

  @ApiProperty({ minimum: 0.01, example: 250 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  price!: number;

  @ApiProperty({ minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  freeBaggageBags!: number;

  @ApiProperty({ minimum: 0.01, example: 23 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  maxBagWeightKg!: number;
}
