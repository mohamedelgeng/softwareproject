import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, Matches } from 'class-validator';
export class BlockRoomDatesDto {
  @ApiProperty({ example: '2027-05-10' }) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate!: string;
  @ApiProperty({ example: '2027-05-13' }) @IsDateString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
}
