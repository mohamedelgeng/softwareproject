import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

/** ACC-15: admin list of hotels or airlines. */
export class ListProvidersDto {
  @ApiPropertyOptional({ enum: ['hotel', 'airline'], default: 'hotel' })
  @IsOptional() @IsIn(['hotel', 'airline']) type: 'hotel' | 'airline' = 'hotel';

  @ApiPropertyOptional({ enum: ['active', 'deactivated'] })
  @IsOptional() @IsIn(['active', 'deactivated']) status?: 'active' | 'deactivated';

  @ApiPropertyOptional({ description: 'Search the provider name (and airline code).', maxLength: 100 })
  @IsOptional() @IsString() @MaxLength(100) search?: string;

  @ApiPropertyOptional({ description: 'Only providers without a moderator (for creating one, ACC-13).' })
  @IsOptional() @Transform(({ value }) => value === true || value === 'true') @IsBoolean() unassigned?: boolean;

  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;

  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 50 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 10;
}
