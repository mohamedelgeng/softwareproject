import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

export class CancellationTierDto {
  @ApiProperty({ minimum: 0, example: 7 })
  @IsInt()
  @Min(0)
  daysBeforeDeparture!: number;

  @ApiProperty({ minimum: 0, maximum: 100, example: 80 })
  @IsNumber()
  @Min(0)
  @Max(100)
  refundPercentage!: number;
}
