import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateAirlineDto {
  @ApiProperty({ example: 'Travel Pacific', maxLength: 120 })
  @IsString()
  @Length(1, 120)
  name!: string;

  @ApiProperty({ example: 'TP', minLength: 2, maxLength: 4 })
  @IsString()
  @Matches(/^[A-Za-z0-9]{2,4}$/)
  code!: string;

  @ApiProperty({ required: false, example: '/uploads/airline-logo.png', description: 'JPG/PNG server upload path returned by the media upload endpoint.' })
  @IsOptional()
  @Matches(/^\/uploads\/[A-Za-z0-9._-]+\.(jpg|png)$/i)
  @MaxLength(500)
  logoUrl?: string;
}
