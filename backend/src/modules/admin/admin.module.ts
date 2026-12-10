import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FlightsModule } from '../flights/flights.module';
import { HotelsModule } from '../hotels/hotels.module';
import { AccountsModule } from '../accounts/accounts.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingsModule } from '../bookings/bookings.module';
import { AdminAuditService } from './admin-audit.service';
import { AdminAccountsController } from './admin-accounts.controller';
import { AdminAuditController } from './admin-audit.controller';
import { ContentReportsController } from './content-reports.controller';
import { ContentReportsService } from './content-reports.service';
import { AdminProvidersController } from './admin-providers.controller';
import { AdminProvidersService } from './admin-providers.service';
import { Airline, AirlineSchema } from '../flights/schemas/airline.schema';
import { ContentReport, ContentReportSchema } from './schemas/content-report.schema';
import { BlogPost, BlogPostSchema } from '../blog/schemas/blog-post.schema';
import { BlogComment, BlogCommentSchema } from '../blog/schemas/blog-comment.schema';
import { HotelReview, HotelReviewSchema } from '../hotels/schemas/hotel-review.schema';
import { Itinerary, ItinerarySchema } from '../itineraries/schemas/itinerary.schema';
import { Hotel, HotelSchema } from '../hotels/schemas/hotel.schema';
import {
  AdminAuditEvent,
  AdminAuditEventSchema,
} from './schemas/admin-audit-event.schema';

@Module({
  imports: [
    AccountsModule,
    AuthModule,
    NotificationsModule,
    BookingsModule,
    FlightsModule,
    HotelsModule,
    MongooseModule.forFeature([
      { name: AdminAuditEvent.name, schema: AdminAuditEventSchema },
      { name: ContentReport.name, schema: ContentReportSchema },
      { name: BlogPost.name, schema: BlogPostSchema }, { name: BlogComment.name, schema: BlogCommentSchema },
      { name: HotelReview.name, schema: HotelReviewSchema }, { name: Itinerary.name, schema: ItinerarySchema }, { name: Hotel.name, schema: HotelSchema },
      { name: Airline.name, schema: AirlineSchema },
    ]),
  ],
  controllers: [AdminAccountsController,ContentReportsController,AdminAuditController,AdminProvidersController],
  providers: [AdminAuditService,ContentReportsService,AdminProvidersService],
})
export class AdminModule {}
