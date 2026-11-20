import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, Matches } from 'class-validator';

export class SetTemporaryPasswordDto {
  @ApiProperty({
    minLength: 8,
    maxLength: 128,
    description: 'At least 8 characters, including a letter and a number.',
  })
  @IsString()
  @Length(8, 128)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, {
    message: 'Temporary password must include at least one letter and one number.',
  })
  temporaryPassword!: string;
}
