import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { PLATFORM_CURRENCY } from '../../reference-data/reference-data.constants';

export type UserDocument = HydratedDocument<User>;

export enum UserRole {
  USER = 'user',
  ADMIN = 'admin',
  MODERATOR = 'moderator',
}

export enum UserStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DEACTIVATED = 'deactivated',
}

@Schema({ timestamps: true, collection: 'users' })
export class User {
  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ required: true, trim: true, lowercase: true, unique: true, index: true })
  email!: string;

  @Prop({ required: true, select: false })
  passwordHash!: string;

  @Prop({ required: true, enum: UserRole, default: UserRole.USER, index: true })
  role!: UserRole;

  @Prop({ required: true, enum: UserStatus, default: UserStatus.ACTIVE, index: true })
  status!: UserStatus;

  @Prop({ type: String, trim: true, maxlength: 30, default: null })
  phone!: string | null;

  @Prop({ trim: true, uppercase: true, minlength: 3, maxlength: 3, default: PLATFORM_CURRENCY })
  preferredCurrency!: string;

  @Prop({ required: true, default: true })
  termsAccepted!: boolean;

  @Prop({ required: true, default: Date.now })
  termsAcceptedAt!: Date;

  @Prop({ default: false })
  mustChangePassword!: boolean;

  /**
   * ACC-02: false from registration until the emailed link is opened; booking is blocked until then.
   * Seeded, admin-created and older accounts count as verified.
   */
  @Prop({ default: true })
  emailVerified!: boolean;

  @Prop({ default: 0, min: 0 })
  tokenVersion!: number;

  @Prop({ default: 0, min: 0 })
  failedLoginAttempts!: number;

  @Prop({ type: Date, default: null })
  lockUntil!: Date | null;

  @Prop({ type: Date, default: null })
  lastLoginAt!: Date | null;

  @Prop({ type: String, enum: ['hotel', 'airline'], default: null })
  moderatorProviderType!: 'hotel' | 'airline' | null;

  @Prop({ type: String, default: null })
  moderatorProviderId!: string | null;
}

export const UserSchema = SchemaFactory.createForClass(User);
