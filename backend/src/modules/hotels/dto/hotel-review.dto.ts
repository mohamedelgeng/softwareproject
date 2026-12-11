import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';
export class HotelReviewDto { @ApiProperty({minimum:1,maximum:5}) @IsInt() @Min(1) @Max(5) rating!:number; @ApiPropertyOptional({maxLength:1000}) @IsOptional() @IsString() @MaxLength(1000) text?:string; @ApiProperty() @IsString() bookingId!:string; }
export class UpdateHotelReviewDto { @ApiPropertyOptional({minimum:1,maximum:5}) @IsOptional() @IsInt() @Min(1) @Max(5) rating?:number; @ApiPropertyOptional({maxLength:1000}) @IsOptional() @IsString() @MaxLength(1000) text?:string; }

/** HTL-26: a hotel moderator's reply to a review. */
export class ReviewReplyDto { @ApiProperty({maxLength:1000}) @IsString() @Transform(({value})=>typeof value==='string'?value.trim():value) @IsNotEmpty({message:'Write a reply.'}) @MaxLength(1000) text!:string; }
export class ModeratorReviewsQueryDto { @Type(()=>Number) @IsInt() @Min(1) page=1; @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; @ApiPropertyOptional({enum:['all','unanswered']}) @IsOptional() @IsIn(['all','unanswered']) filter:'all'|'unanswered'='all'; }
