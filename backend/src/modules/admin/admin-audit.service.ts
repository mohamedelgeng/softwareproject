import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  AdminAuditAction,
  AdminAuditEvent,
} from './schemas/admin-audit-event.schema';

@Injectable()
export class AdminAuditService {
  constructor(
    @InjectModel(AdminAuditEvent.name)
    private readonly events: Model<AdminAuditEvent>,
  ) {}

  async recordUserStatusChange(
    actorUserId: string,
    targetUserId: string,
    action: AdminAuditAction,
  ): Promise<void> {
    await this.events.create({
      actorUserId: new Types.ObjectId(actorUserId),
      targetUserId: new Types.ObjectId(targetUserId),
      action,
    });
  }

  async recordProviderStatusChange(actorUserId: string, providerType: 'hotel' | 'airline', providerId: string, action: AdminAuditAction): Promise<void> {
    await this.events.create({ actorUserId: new Types.ObjectId(actorUserId), targetUserId: null, targetType: providerType, targetId: providerId, action });
  }

  async recordContentAction(actorUserId:string,targetType:string,targetId:string,action:AdminAuditAction):Promise<void>{await this.events.create({actorUserId:new Types.ObjectId(actorUserId),targetUserId:null,targetType,targetId,action});}
}
