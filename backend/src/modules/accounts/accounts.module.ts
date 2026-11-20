import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsService } from './accounts.service';
import { User, UserSchema } from './schemas/user.schema';
import { Booking, BookingSchema } from '../bookings/schemas/booking.schema';
import { ReferenceDataModule } from '../reference-data/reference-data.module';

@Module({
  imports: [ReferenceDataModule, MongooseModule.forFeature([{ name: User.name, schema: UserSchema }, { name: Booking.name, schema: BookingSchema }])],
  controllers: [],
  providers: [AccountsService],
  exports: [AccountsService, MongooseModule],
})
export class AccountsModule {}
