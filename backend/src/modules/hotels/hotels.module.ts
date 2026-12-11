import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { ReferenceDataModule } from '../reference-data/reference-data.module';
import { HotelsController } from './hotels.controller';
import { HotelsService } from './hotels.service';
import { Hotel, HotelSchema } from './schemas/hotel.schema';
import { Room, RoomSchema } from './schemas/room.schema';
import { RoomInventory, RoomInventorySchema } from './schemas/room-inventory.schema';
import { HotelReview, HotelReviewSchema } from './schemas/hotel-review.schema';
import { Booking, BookingSchema } from '../bookings/schemas/booking.schema';
import { User, UserSchema } from '../accounts/schemas/user.schema';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({ imports: [AuthModule, ReferenceDataModule, NotificationsModule, MongooseModule.forFeature([{ name: Hotel.name, schema: HotelSchema }, { name: Room.name, schema: RoomSchema }, { name: RoomInventory.name, schema: RoomInventorySchema }, { name: HotelReview.name, schema: HotelReviewSchema }, { name: Booking.name, schema: BookingSchema }, { name: User.name, schema: UserSchema }])], controllers: [HotelsController], providers: [HotelsService], exports: [HotelsService] })
export class HotelsModule {}
