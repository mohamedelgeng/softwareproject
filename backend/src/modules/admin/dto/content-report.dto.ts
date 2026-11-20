import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsMongoId, IsString, MaxLength, MinLength } from 'class-validator';
import { ReportResolution, ReportTargetType } from '../schemas/content-report.schema';
export class CreateContentReportDto { @ApiProperty({enum:ReportTargetType}) @IsEnum(ReportTargetType) targetType!:ReportTargetType; @ApiProperty() @IsMongoId() targetId!:string; @ApiProperty({minLength:3,maxLength:500}) @IsString() @MinLength(3) @MaxLength(500) reason!:string; }
export class ResolveContentReportDto { @ApiProperty({enum:ReportResolution}) @IsEnum(ReportResolution) resolution!:ReportResolution; }
