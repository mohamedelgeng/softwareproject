import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';

/** ITN-27: which booking goes on which day. */
export class LinkBookingDto {
  @ApiProperty() @IsMongoId({ message: 'Choose one of your bookings.' }) bookingId!: string;
  @ApiProperty() @IsMongoId({ message: 'Choose a day of the itinerary.' }) dayId!: string;
}
