import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';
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

  async list(query: ListAuditLogsDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const filter: FilterQuery<AdminAuditEvent> = {};
    if (query.action) filter.action = query.action;
    if (query.actorUserId) filter.actorUserId = new Types.ObjectId(query.actorUserId);
    if (query.targetType) filter.targetType = query.targetType.trim();
    if (query.targetId) {
      const targetId = query.targetId.trim();
      filter.$or = Types.ObjectId.isValid(targetId)
        ? [{ targetId }, { targetUserId: new Types.ObjectId(targetId) }]
        : [{ targetId }];
    }

    const from = query.from ? new Date(query.from) : undefined;
    // A date-only "to" value includes that whole day (UTC), so compare against the next midnight.
    const toIsDateOnly = query.to !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(query.to);
    const to = query.to
      ? toIsDateOnly
        ? new Date(Date.parse(`${query.to}T00:00:00Z`) + 24 * 60 * 60 * 1000)
        : new Date(query.to)
      : undefined;
    if (from && to && from >= to) {
      throw new BadRequestException('The "from" date must not be after the "to" date.');
    }
    if (from || to) {
      filter.createdAt = {
        ...(from && { $gte: from }),
        ...(to && (toIsDateOnly ? { $lt: to } : { $lte: to })),
      };
    }

    const [events, totalItems] = await Promise.all([
      this.events
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('actorUserId', 'name email role')
        .populate('targetUserId', 'name email role status')
        .lean()
        .exec(),
      this.events.countDocuments(filter).exec(),
    ]);

    const items = events.map((event: any) => ({
      id: String(event._id),
      action: event.action,
      createdAt: event.createdAt,
      actor: event.actorUserId
        ? { id: String(event.actorUserId._id), name: event.actorUserId.name, email: event.actorUserId.email, role: event.actorUserId.role }
        : null,
      targetType: event.targetType,
      targetId: event.targetId ?? (event.targetUserId ? String(event.targetUserId._id) : null),
      targetUser: event.targetUserId
        ? { id: String(event.targetUserId._id), name: event.targetUserId.name, email: event.targetUserId.email, role: event.targetUserId.role, status: event.targetUserId.status }
        : null,
    }));
    return { items, page, limit, totalItems, totalPages: Math.ceil(totalItems / limit) };
  }

  async recordContentAction(actorUserId:string,targetType:string,targetId:string,action:AdminAuditAction):Promise<void>{await this.events.create({actorUserId:new Types.ObjectId(actorUserId),targetUserId:null,targetType,targetId,action});}
}
