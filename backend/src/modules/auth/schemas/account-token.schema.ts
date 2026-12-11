import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export enum AccountTokenPurpose {
  /** ACC-02: confirm the email address after registration. */
  VERIFY_EMAIL = 'verify_email',
  /** ACC-07: choose a new password after "forgot password". */
  RESET_PASSWORD = 'reset_password',
}

/**
 * A single-use emailed link. Only a SHA-256 hash of the token is stored; the token itself exists
 * only in the email. A newer link for the same purpose invalidates the older ones.
 */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'account_tokens' })
export class AccountToken {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  userId!: Types.ObjectId;

  @Prop({ required: true, enum: AccountTokenPurpose })
  purpose!: AccountTokenPurpose;

  @Prop({ required: true, unique: true })
  tokenHash!: string;

  @Prop({ required: true })
  expiresAt!: Date;

  @Prop({ type: Date, default: null })
  usedAt!: Date | null;

  @Prop({ type: Date, default: null })
  invalidatedAt!: Date | null;
}

export const AccountTokenSchema = SchemaFactory.createForClass(AccountToken);
// Expired links are removed by MongoDB a day after they lapse.
AccountTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
