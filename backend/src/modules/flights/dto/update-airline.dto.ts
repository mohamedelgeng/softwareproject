import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { CancellationTierDto } from './cancellation-tier.dto';

export class UpdateAirlineDto {
  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @IsString()
  @Length(1, 120)
  name?: string;

  @ApiPropertyOptional({ example: '/uploads/airline-logo.png', description: 'JPG/PNG server upload path returned by the media upload endpoint.' })
  @IsOptional()
  @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i)
  @MaxLength(500)
  logoUrl?: string;

  @ApiPropertyOptional({ minimum: 0.01, description: 'FLT-08: price per extra bag; must be greater than 0.' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01, { message: 'extraBagPrice must be greater than 0.' })
  extraBagPrice?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10)
  maxExtraBags?: number;

  @ApiPropertyOptional({ type: [CancellationTierDto] })
  @IsOptional()
  @IsArray()
  @ArrayUnique((tier: CancellationTierDto) => tier.daysBeforeDeparture)
  @ValidateNested({ each: true })
  @Type(() => CancellationTierDto)
  cancellationTiers?: CancellationTierDto[];
}
