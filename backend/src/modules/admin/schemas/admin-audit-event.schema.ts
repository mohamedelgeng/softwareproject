import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export enum AdminAuditAction {
  USER_SUSPENDED = 'user_suspended',
  USER_REACTIVATED = 'user_reactivated',
  MODERATOR_SUSPENDED = 'moderator_suspended',
  MODERATOR_REACTIVATED = 'moderator_reactivated',
  PROVIDER_DEACTIVATED = 'provider_deactivated',
  PROVIDER_REACTIVATED = 'provider_reactivated',
  CONTENT_HIDDEN = 'content_hidden',
  CONTENT_DELETED = 'content_deleted',
  REPORT_RESOLVED = 'report_resolved',
}

@Schema({
  timestamps: { createdAt: true, updatedAt: false },
  collection: 'admin_audit_events',
})
export class AdminAuditEvent {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true })
  actorUserId!: Types.ObjectId;

  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', default: null, index: true })
  targetUserId!: Types.ObjectId | null;

  @Prop({ type: String, default: 'user' })
  targetType!: string;

  @Prop({ type: String, default: null })
  targetId!: string | null;

  @Prop({ required: true, enum: AdminAuditAction })
  action!: AdminAuditAction;
}

export const AdminAuditEventSchema = SchemaFactory.createForClass(AdminAuditEvent);
// Supports the newest-first audit log listing (GEN-07).
AdminAuditEventSchema.index({ createdAt: -1 });
