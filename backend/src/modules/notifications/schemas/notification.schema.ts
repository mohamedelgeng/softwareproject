import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export enum NotificationType {
  BOOKING_CONFIRMED = 'booking_confirmed',
  BOOKING_CANCELLED = 'booking_cancelled',
  REFUND_ISSUED = 'refund_issued',
  FLIGHT_SCHEDULE_CHANGED = 'flight_schedule_changed',
  ACCOUNT_SUSPENDED = 'account_suspended',
  ACCOUNT_REACTIVATED = 'account_reactivated',
  PROVIDER_SUSPENDED = 'provider_suspended',
  PROVIDER_REACTIVATED = 'provider_reactivated',
  /** HTL-26: a hotel replied to the user's review. */
  REVIEW_REPLY = 'review_reply',
  /** FLT-27: a flight booking was moved to another flight. */
  BOOKING_CHANGED = 'booking_changed',
}

@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'notifications' })
export class Notification {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  recipientUserId!: Types.ObjectId;

  @Prop({ required: true, enum: NotificationType, index: true })
  type!: NotificationType;

  @Prop({ required: true, trim: true, maxlength: 120 })
  title!: string;

  @Prop({ required: true, trim: true, maxlength: 1000 })
  message!: string;

  @Prop({ type: String, default: null })
  entityType!: string | null;

  @Prop({ type: String, default: null })
  entityId!: string | null;

  @Prop({ type: Date, default: null, index: true })
  readAt!: Date | null;

  createdAt!: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ recipientUserId: 1, createdAt: -1, _id: -1 });
