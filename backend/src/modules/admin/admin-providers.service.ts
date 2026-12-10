import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, Model, Types } from 'mongoose';
import { User } from '../accounts/schemas/user.schema';
import { Airline } from '../flights/schemas/airline.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { ListProvidersDto } from './dto/list-providers.dto';

export type ProviderRef = { type: 'hotel' | 'airline'; id: string; name: string; status: string };

/** Read-only provider lookups for the admin dashboard (ACC-13, ACC-15, GEN-07). */
@Injectable()
export class AdminProvidersService {
  constructor(
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Airline.name) private readonly airlines: Model<Airline>,
    @InjectModel(User.name) private readonly users: Model<User>,
  ) {}

  /** Hotels or airlines with status and their moderator, newest first. */
  async list(query: ListProvidersDto) {
    const { type, page, limit } = query;
    const filter: FilterQuery<any> = {};
    if (query.status) filter.status = query.status;
    if (query.unassigned) filter.moderatorUserId = null;
    const search = query.search?.trim();
    if (search) {
      const expression = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = type === 'airline' ? [{ name: expression }, { code: expression }] : [{ name: expression }, { cityCode: expression }];
    }
    const model: Model<any> = type === 'airline' ? this.airlines : this.hotels;
    const fields = type === 'airline' ? 'name code logoUrl status moderatorUserId createdAt' : 'name cityCode countryCode starClass imageUrls status moderatorUserId averageRating reviewCount createdAt';
    const [rows, totalItems, active, deactivated] = await Promise.all([
      model.find(filter).select(fields).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      model.countDocuments(filter).exec(),
      model.countDocuments({ status: 'active' }).exec(),
      model.countDocuments({ status: 'deactivated' }).exec(),
    ]);
    const moderatorIds = rows.map((r: any) => r.moderatorUserId).filter((id: any) => id && Types.ObjectId.isValid(id));
    const moderators = new Map(
      (await this.users.find({ _id: { $in: moderatorIds } }).select('name email status').lean().exec()).map((u: any) => [String(u._id), { id: String(u._id), name: u.name, email: u.email, status: u.status }]),
    );
    const items = rows.map((r: any) => ({
      id: String(r._id),
      type,
      name: r.name,
      status: r.status,
      createdAt: r.createdAt,
      ...(type === 'airline'
        ? { code: r.code, logoUrl: r.logoUrl ?? null }
        : { cityCode: r.cityCode, countryCode: r.countryCode, starClass: r.starClass, imageUrl: r.imageUrls?.[0] ?? null, averageRating: r.averageRating ?? 0, reviewCount: r.reviewCount ?? 0 }),
      moderator: r.moderatorUserId ? moderators.get(String(r.moderatorUserId)) ?? null : null,
    }));
    return { items, page, limit, totalItems, totalPages: Math.ceil(totalItems / limit), statusCounts: { active, deactivated } };
  }

  /** Moderator account ID -> the provider it manages. */
  async forModerators(userIds: string[]): Promise<Map<string, ProviderRef>> {
    const ids = userIds.filter(Boolean);
    if (!ids.length) return new Map();
    const [hotels, airlines] = await Promise.all([
      this.hotels.find({ moderatorUserId: { $in: ids } }).select('name status moderatorUserId').lean().exec(),
      this.airlines.find({ moderatorUserId: { $in: ids } }).select('name status moderatorUserId').lean().exec(),
    ]);
    const map = new Map<string, ProviderRef>();
    for (const h of hotels as any[]) map.set(String(h.moderatorUserId), { type: 'hotel', id: String(h._id), name: h.name, status: h.status });
    for (const a of airlines as any[]) map.set(String(a.moderatorUserId), { type: 'airline', id: String(a._id), name: a.name, status: a.status });
    return map;
  }

  /** Provider names for audit entries, keyed "type:id". */
  async names(refs: { type: string; id: string }[]): Promise<Map<string, string>> {
    const ids = (type: string) => refs.filter((r) => r.type === type && Types.ObjectId.isValid(r.id)).map((r) => r.id);
    const [hotels, airlines] = await Promise.all([
      ids('hotel').length ? this.hotels.find({ _id: { $in: ids('hotel') } }).select('name').lean().exec() : [],
      ids('airline').length ? this.airlines.find({ _id: { $in: ids('airline') } }).select('name').lean().exec() : [],
    ]);
    const map = new Map<string, string>();
    for (const h of hotels as any[]) map.set(`hotel:${String(h._id)}`, h.name);
    for (const a of airlines as any[]) map.set(`airline:${String(a._id)}`, a.name);
    return map;
  }
}
