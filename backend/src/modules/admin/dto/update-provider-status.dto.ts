import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { HotelStatus } from '../../hotels/schemas/hotel.schema';
export class UpdateProviderStatusDto {
  @ApiProperty({ enum: [HotelStatus.ACTIVE, HotelStatus.DEACTIVATED] }) @IsEnum(HotelStatus) status!: HotelStatus;
}
