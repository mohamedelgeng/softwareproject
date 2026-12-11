import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../accounts/schemas/user.schema';
import { ContentReport, ContentReportSchema } from '../admin/schemas/content-report.schema';
import { AuthModule } from '../auth/auth.module';
import { Booking, BookingSchema } from '../bookings/schemas/booking.schema';
import { Airline, AirlineSchema } from '../flights/schemas/airline.schema';
import { Flight, FlightSchema } from '../flights/schemas/flight.schema';
import { HotelReview, HotelReviewSchema } from '../hotels/schemas/hotel-review.schema';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import { RoomInventory, RoomInventorySchema } from '../hotels/schemas/room-inventory.schema';
import { Room, RoomSchema } from '../hotels/schemas/room.schema';
import { DashboardsController } from './dashboards.controller';
import { DashboardsService } from './dashboards.service';

/** Read-only analytics behind the admin and moderator dashboards. */
@Module({
  imports: [
    AuthModule,
    MongooseModule.forFeature([
      { name: Booking.name, schema: BookingSchema }, { name: User.name, schema: UserSchema },
      { name: Hotel.name, schema: HotelSchema }, { name: Airline.name, schema: AirlineSchema },
      { name: Flight.name, schema: FlightSchema }, { name: Room.name, schema: RoomSchema },
      { name: RoomInventory.name, schema: RoomInventorySchema }, { name: HotelReview.name, schema: HotelReviewSchema },
      { name: ContentReport.name, schema: ContentReportSchema },
    ]),
  ],
  controllers: [DashboardsController],
  providers: [DashboardsService],
})
export class DashboardsModule {}
