import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsMongoId, IsOptional, Max, Min } from 'class-validator';
import { FavouriteType } from './favourite.schema';

export class FavouriteTargetDto {
  @ApiProperty({ enum: FavouriteType }) @IsEnum(FavouriteType, { message: 'Choose a hotel or an itinerary.' }) targetType!: FavouriteType;
  @ApiProperty() @IsMongoId({ message: 'Choose a valid item.' }) targetId!: string;
}

export class ListFavouritesDto {
  @ApiPropertyOptional({ enum: FavouriteType }) @IsOptional() @IsEnum(FavouriteType) type?: FavouriteType;
  @ApiPropertyOptional({ default: 1 }) @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 10 }) @Type(() => Number) @IsInt() @Min(1) @Max(10) limit = 10;
}
