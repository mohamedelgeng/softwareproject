import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsMongoId } from 'class-validator';
import { IsTrue } from '../../../common/validators/is-true.validator';
export class CancelBookingDto {
  @ApiProperty() @IsMongoId() bookingId!: string;
  @ApiProperty({ description: 'Set true only after the displayed refund quote has been reviewed.' }) @IsBoolean() @IsTrue() confirmCancellation!: boolean;
}
