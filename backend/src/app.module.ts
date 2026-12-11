import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import * as Joi from 'joi';
import { HealthModule } from './health/health.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { BookingsModule } from './modules/bookings/bookings.module';
import { MailModule } from './modules/mail/mail.module';
import { FavouritesModule } from './modules/favourites/favourites.module';
import { DashboardsModule } from './modules/dashboards/dashboards.module';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { BlogModule } from './modules/blog/blog.module';
import { FlightsModule } from './modules/flights/flights.module';
import { HotelsModule } from './modules/hotels/hotels.module';
import { ItinerariesModule } from './modules/itineraries/itineraries.module';
import { MediaModule } from './modules/media/media.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['../.env', '.env'],
      validationSchema: Joi.object({
        NODE_ENV: Joi.string()
          .valid('development', 'production', 'test')
          .default('development'),
        PORT: Joi.number().port().default(3000),
        MONGODB_URI: Joi.string()
          .pattern(/^mongodb(?:\+srv)?:\/\/\S+$/)
          .required(),
        JWT_ACCESS_SECRET: Joi.string().min(32).required(),
        JWT_REFRESH_SECRET: Joi.string().min(32).required(),
        // Database inside the cluster; the evaluation data uses its own (see backend/evaluation/README.md).
        MONGODB_DB_NAME: Joi.string()
          .pattern(/^[A-Za-z0-9_-]{1,38}$/)
          .default('travel_platform'),
      }),
      validationOptions: {
        allowUnknown: true,
        abortEarly: false,
      },
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.getOrThrow<string>('MONGODB_URI'),
        dbName: configService.get<string>('MONGODB_DB_NAME') ?? 'travel_platform',
        connectionFactory: (connection) => {
          console.log(`[database] Connected to MongoDB successfully (database ${connection.name}).`);
          connection.on('disconnected', () => {
            console.warn('[database] MongoDB connection closed.');
          });
          connection.on('reconnected', () => {
            console.log('[database] Connection to MongoDB was restored.');
          });
          return connection;
        },
        connectionErrorFactory: (error) => {
          console.error(
            '[database] Could not connect after retries. Check the MongoDB URI, internet/DNS, Atlas cluster status, and IP access list.',
          );
          return error;
        },
      }),
    }),
    HealthModule,
    MailModule,
    AuthModule,
    AccountsModule,
    BookingsModule,
    DashboardsModule,
    FavouritesModule,
    AdminModule,
    FlightsModule,
    HotelsModule,
    PaymentsModule,
    ItinerariesModule,
    BlogModule,
    NotificationsModule,
    MediaModule,
    ReferenceDataModule,
  ],
})
export class AppModule {}
