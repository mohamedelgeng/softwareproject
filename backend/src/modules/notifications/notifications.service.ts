import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Notification, NotificationType } from './schemas/notification.schema';

export type CreateNotificationInput = {
  recipientUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string;
};

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notifications: Model<Notification>,
  ) {}

  async create(input: CreateNotificationInput): Promise<void> {
    await this.notifications.create({
      recipientUserId: new Types.ObjectId(input.recipientUserId),
      type: input.type,
      title: input.title,
      message: input.message,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      readAt: null,
    });
  }

  async listForUser(userId: string, page: number, limit: number) {
    const filter = { recipientUserId: new Types.ObjectId(userId) };
    const [items, totalItems, unreadCount] = await Promise.all([
      this.notifications
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean()
        .exec(),
      this.notifications.countDocuments(filter).exec(),
      this.notifications.countDocuments({ ...filter, readAt: null }).exec(),
    ]);

    return {
      items: items.map((item) => ({
        id: item._id.toString(),
        type: item.type,
        title: item.title,
        message: item.message,
        entityType: item.entityType,
        entityId: item.entityId,
        readAt: item.readAt,
        createdAt: item.createdAt,
      })),
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
      unreadCount,
    };
  }

  unreadCount(userId: string): Promise<number> {
    return this.notifications
      .countDocuments({ recipientUserId: new Types.ObjectId(userId), readAt: null })
      .exec();
  }

  async markRead(userId: string, notificationId: string): Promise<void> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw new NotFoundException('Notification not found.');
    }
    const updated = await this.notifications
      .findOneAndUpdate(
        { _id: notificationId, recipientUserId: new Types.ObjectId(userId) },
        [{ $set: { readAt: { $ifNull: ['$readAt', '$$NOW'] } } }],
      )
      .exec();
    if (!updated) throw new NotFoundException('Notification not found.');
  }

  async markAllRead(userId: string): Promise<{ modifiedCount: number }> {
    const result = await this.notifications.updateMany(
      { recipientUserId: new Types.ObjectId(userId), readAt: null },
      { $set: { readAt: new Date() } },
    );
    return { modifiedCount: result.modifiedCount };
  }
}
