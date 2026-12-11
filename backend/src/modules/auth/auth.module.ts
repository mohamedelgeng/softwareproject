import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AccountsModule } from '../accounts/accounts.module';
import { AccountsController } from './accounts.controller';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { RolesGuard } from './roles.guard';
import { Session, SessionSchema } from './schemas/session.schema';
import { AccountToken, AccountTokenSchema } from './schemas/account-token.schema';
import { AccountEmailService } from './account-email.service';

@Module({
  imports: [
    AccountsModule,
    MongooseModule.forFeature([
      { name: Session.name, schema: SessionSchema },
      { name: AccountToken.name, schema: AccountTokenSchema },
    ]),
  ],
  controllers: [AuthController, AccountsController],
  providers: [AuthService, AuthGuard, RolesGuard, AccountEmailService],
  exports: [AuthGuard, AuthService, RolesGuard],
})
export class AuthModule {}
