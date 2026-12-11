import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { BookingsModule } from '../bookings/bookings.module';
import { FlightChangesController } from './flight-changes.controller';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({ imports: [AuthModule, BookingsModule], controllers: [PaymentsController, FlightChangesController], providers: [PaymentsService], exports:[PaymentsService] })
export class PaymentsModule {}
