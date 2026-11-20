import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { BlogPostStatus } from '../schemas/blog-post.schema';
export class CreatePostDto {
  @ApiProperty() @IsString() @MaxLength(150) title!: string;
  @ApiProperty() @IsString() @MaxLength(50000) body!: string;
  @ApiPropertyOptional({ enum: BlogPostStatus }) @IsOptional() @IsEnum(BlogPostStatus) status?: BlogPostStatus;
  @ApiPropertyOptional({ type: [String], maxItems: 5 }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) tags?: string[];
  @ApiPropertyOptional({ type: [String], maxItems: 5 }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i, {each:true}) images?: string[];
}
export class UpdatePostDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) body?: string;
  @ApiPropertyOptional({ enum: BlogPostStatus }) @IsOptional() @IsEnum(BlogPostStatus) status?: BlogPostStatus;
  @ApiPropertyOptional({ type: [String], maxItems: 5 }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) tags?: string[];
  @ApiPropertyOptional({ type: [String], maxItems: 5 }) @IsOptional() @IsArray() @ArrayMaxSize(5) @IsString({each:true}) @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i, {each:true}) images?: string[];
}
export class CommentDto { @ApiProperty({ maxLength: 500 }) @IsString() @MaxLength(500) body!: string; }
export class ListPostsDto { @ApiPropertyOptional() @IsOptional() @IsString() tag?: string; @ApiPropertyOptional() @IsOptional() @IsString() keyword?: string; @ApiPropertyOptional({type:Number,default:1}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) page=1; @ApiPropertyOptional({type:Number,default:10,maximum:10}) @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; }
