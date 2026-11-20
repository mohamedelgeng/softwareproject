import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class ReferenceDataQueryDto {
  @ApiPropertyOptional({type:Number,minimum:1,default:1}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) page=1;
  @ApiPropertyOptional({type:Number,minimum:1,maximum:10,default:10}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10;
  @ApiPropertyOptional({ example: 'EG', minLength: 2, maxLength: 2 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{2}$/)
  countryCode?: string;

  @ApiPropertyOptional({ example: 'CAI', minLength: 3, maxLength: 3 })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/)
  cityCode?: string;
}
