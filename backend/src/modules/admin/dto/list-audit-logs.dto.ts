import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { AdminAuditAction } from '../schemas/admin-audit-event.schema';

export class ListAuditLogsDto {
  @ApiPropertyOptional({ type: Number, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10)
  limit = 10;

  @ApiPropertyOptional({ enum: AdminAuditAction, description: 'Only events with this action.' })
  @IsOptional()
  @IsEnum(AdminAuditAction)
  action?: AdminAuditAction;

  @ApiPropertyOptional({ description: 'Only events performed by this admin account ID.' })
  @IsOptional()
  @IsMongoId()
  actorUserId?: string;

  @ApiPropertyOptional({
    description: 'Only events on this kind of target, for example user, hotel, airline, post, comment, review, itinerary.',
    maxLength: 40,
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  targetType?: string;

  @ApiPropertyOptional({ description: 'Only events on this target ID (user, provider or content).' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  targetId?: string;

  @ApiPropertyOptional({ description: 'Earliest event date (inclusive), ISO 8601 date or date-time.', example: '2026-11-01' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Latest event date (inclusive), ISO 8601 date or date-time.', example: '2026-11-30' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
