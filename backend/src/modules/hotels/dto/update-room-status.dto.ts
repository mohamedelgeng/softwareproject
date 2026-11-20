import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { RoomStatus } from '../schemas/room.schema';
export class UpdateRoomStatusDto {
  @ApiProperty({ enum: RoomStatus }) @IsEnum(RoomStatus) status!: RoomStatus;
}
