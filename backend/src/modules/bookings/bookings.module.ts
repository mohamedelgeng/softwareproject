import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReferenceDataModule } from '../reference-data/reference-data.module';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import { Room, RoomSchema } from '../hotels/schemas/room.schema';
import { RoomInventory, RoomInventorySchema } from '../hotels/schemas/room-inventory.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { Airline, AirlineSchema } from '../flights/schemas/airline.schema';
import { Booking, BookingSchema } from './schemas/booking.schema';
import { SeatAssignment, SeatAssignmentSchema } from './schemas/seat-assignment.schema';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';

@Module({
  imports: [AuthModule, NotificationsModule, ReferenceDataModule, MongooseModule.forFeature([
    { name: Booking.name, schema: BookingSchema }, { name: Hotel.name, schema: HotelSchema },
    { name: Room.name, schema: RoomSchema }, { name: RoomInventory.name, schema: RoomInventorySchema },
    { name: Flight.name, schema: FlightSchema }, { name: Airline.name, schema: AirlineSchema },
    { name: SeatAssignment.name, schema: SeatAssignmentSchema },
  ])],
  controllers: [BookingsController], providers: [BookingsService], exports: [BookingsService, MongooseModule],
})
export class BookingsModule {}
