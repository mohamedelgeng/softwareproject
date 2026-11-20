import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsString, Length, Matches, MaxLength } from 'class-validator';

export class CreateModeratorDto {
  @ApiProperty() @IsString() @Length(1, 100) name!: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiProperty({ description: 'Temporary password; the moderator must replace it on first use.' }) @IsString() @Length(8, 128) @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/) temporaryPassword!: string;
  @ApiProperty({ enum: ['hotel', 'airline'] }) @IsIn(['hotel', 'airline']) providerType!: 'hotel' | 'airline';
  @ApiProperty() @IsString() providerId!: string;
}
