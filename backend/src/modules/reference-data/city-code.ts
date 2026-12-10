import { applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/**
 * City IDs come from the official reference dataset (cities.csv `city_id`):
 * lowercase words joined by underscores, for example `cairo` or `new_york`.
 */
export const CITY_CODE_PATTERN = /^[a-z][a-z0-9_]*$/;
export const CITY_CODE_MAX_LENGTH = 60;

export function normalizeCityCode(value: string): string {
  return value.trim().toLowerCase();
}

/** Validates a city ID field and normalises it to lowercase before validation. */
export function IsCityCode(options: { optional?: boolean; description?: string } = {}) {
  const docs = {
    example: 'cairo',
    description: options.description ?? 'City ID from the reference data, e.g. cairo or new_york.',
    maxLength: CITY_CODE_MAX_LENGTH,
  };
  return applyDecorators(
    options.optional ? ApiPropertyOptional(docs) : ApiProperty(docs),
    ...(options.optional ? [IsOptional()] : []),
    Transform(({ value }) => (typeof value === 'string' ? normalizeCityCode(value) : value)),
    IsString(),
    MaxLength(CITY_CODE_MAX_LENGTH),
    Matches(CITY_CODE_PATTERN, { message: '$property must be a city ID from the reference data, e.g. cairo or new_york.' }),
  );
}
