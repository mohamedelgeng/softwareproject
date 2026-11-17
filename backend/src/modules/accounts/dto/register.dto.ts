import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsBoolean,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsTrue } from '../../../common/validators/is-true.validator';

export class RegisterDto {
  @ApiProperty({ example: 'Alex Morgan', maxLength: 100 })
  @IsString()
  @Length(1, 100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  name!: string;

  @ApiProperty({ example: 'alex@example.com' })
  @IsEmail()
  @MaxLength(254)
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  email!: string;

  @ApiProperty({ minLength: 8, description: 'At least 8 characters, including a letter and a number.' })
  @IsString()
  @Length(8, 128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Password must include at least one letter and one number.',
  })
  password!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  @IsTrue({ message: 'You must accept the terms and privacy policy.' })
  termsAccepted!: boolean;
}
