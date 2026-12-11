import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'alex@example.com' })
  @IsEmail()
  @MaxLength(254)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'The token from the emailed link.' })
  @IsString()
  @Length(20, 200)
  token!: string;

  @ApiProperty({ minLength: 8, description: 'At least 8 characters, including a letter and a number.' })
  @IsString()
  @Length(8, 128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: 'Password must include at least one letter and one number.' })
  newPassword!: string;
}

export class VerifyEmailDto {
  @ApiProperty({ description: 'The token from the emailed link.' })
  @IsString()
  @Length(20, 200)
  token!: string;
}
