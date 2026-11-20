import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../accounts/schemas/user.schema';
import { ReferenceDataModule } from '../reference-data/reference-data.module';
import { Itinerary, ItinerarySchema } from './schemas/itinerary.schema';
import { ItinerariesController } from './itineraries.controller';
import { ItinerariesService } from './itineraries.service';
import { HotelsModule } from '../hotels/hotels.module';
import { FlightsModule } from '../flights/flights.module';

@Module({ imports: [AuthModule, ReferenceDataModule, HotelsModule,FlightsModule,MongooseModule.forFeature([{ name: Itinerary.name, schema: ItinerarySchema }, { name: User.name, schema: UserSchema }])], controllers: [ItinerariesController], providers: [ItinerariesService], exports: [ItinerariesService] })
export class ItinerariesModule {}
