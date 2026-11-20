import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
export class HotelReviewDto { @ApiProperty({minimum:1,maximum:5}) @IsInt() @Min(1) @Max(5) rating!:number; @ApiPropertyOptional({maxLength:1000}) @IsOptional() @IsString() @MaxLength(1000) text?:string; @ApiProperty() @IsString() bookingId!:string; }
export class UpdateHotelReviewDto { @ApiPropertyOptional({minimum:1,maximum:5}) @IsOptional() @IsInt() @Min(1) @Max(5) rating?:number; @ApiPropertyOptional({maxLength:1000}) @IsOptional() @IsString() @MaxLength(1000) text?:string; }
