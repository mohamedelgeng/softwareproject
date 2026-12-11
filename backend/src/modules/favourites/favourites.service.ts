import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Hotel, HotelStatus } from '../hotels/schemas/hotel.schema';
import { Itinerary, ItineraryVisibility } from '../itineraries/schemas/itinerary.schema';
import { Favourite, FavouriteType } from './favourite.schema';

/** BON-02: travellers save hotels and public itineraries and see them in one list. */
@Injectable()
export class FavouritesService {
  constructor(
    @InjectModel(Favourite.name) private readonly favourites: Model<Favourite>,
    @InjectModel(Hotel.name) private readonly hotels: Model<Hotel>,
    @InjectModel(Itinerary.name) private readonly itineraries: Model<Itinerary>,
  ) {}

  async add(userId: string, targetType: FavouriteType, targetId: string) {
    if (targetType === FavouriteType.HOTEL) {
      if (!(await this.hotels.exists({ _id: targetId, status: HotelStatus.ACTIVE }))) throw new NotFoundException('Hotel not found.');
    } else {
      const itinerary = await this.itineraries.findOne({ _id: targetId, visibility: ItineraryVisibility.PUBLIC, hidden: false }).select('ownerId').lean().exec();
      if (!itinerary) throw new NotFoundException('Public itinerary not found.');
      if (String(itinerary.ownerId) === userId) throw new BadRequestException('This is your own itinerary; it is already in My plans.');
    }
    // Saving twice is harmless: the unique index keeps one entry.
    await this.favourites.updateOne(
      { userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) },
      { $setOnInsert: { userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) } },
      { upsert: true },
    );
    return { saved: true };
  }

  async remove(userId: string, targetType: FavouriteType, targetId: string) {
    await this.favourites.deleteOne({ userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) });
    return { saved: false };
  }

  async isSaved(userId: string, targetType: FavouriteType, targetId: string) {
    return { saved: Boolean(await this.favourites.exists({ userId: new Types.ObjectId(userId), targetType, targetId: new Types.ObjectId(targetId) })) };
  }

  /** Newest first. Items that were removed, deactivated or made private stay listed as unavailable, so the user can tidy up. */
  async list(userId: string, type: FavouriteType | undefined, page: number, limit: number) {
    const filter: Record<string, unknown> = { userId: new Types.ObjectId(userId) };
    if (type) filter.targetType = type;
    const [rows, totalItems, counts] = await Promise.all([
      this.favourites.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.favourites.countDocuments(filter),
      this.favourites.aggregate([{ $match: { userId: new Types.ObjectId(userId) } }, { $group: { _id: '$targetType', count: { $sum: 1 } } }]).exec(),
    ]);
    const hotelIds = rows.filter((r) => r.targetType === FavouriteType.HOTEL).map((r) => r.targetId);
    const itineraryIds = rows.filter((r) => r.targetType === FavouriteType.ITINERARY).map((r) => r.targetId);
    const [hotels, itineraries] = await Promise.all([
      this.hotels.find({ _id: { $in: hotelIds }, status: HotelStatus.ACTIVE }).select('name cityCode countryCode starClass averageRating reviewCount imageUrls').lean().exec(),
      this.itineraries.find({ _id: { $in: itineraryIds }, visibility: ItineraryVisibility.PUBLIC, hidden: false }).select('title countryCodes startDate days.cityCode days.activities.images ownerId').populate('ownerId', 'name status').lean().exec(),
    ]);
    const hotelById = new Map(hotels.map((h) => [String(h._id), h]));
    const itineraryById = new Map(itineraries.filter((i: any) => i.ownerId?.status !== 'deactivated').map((i) => [String(i._id), i]));
    const items = rows.map((row) => {
      const id = String(row.targetId);
      const base = { targetType: row.targetType, targetId: id, savedAt: row.createdAt };
      if (row.targetType === FavouriteType.HOTEL) {
        const h = hotelById.get(id);
        return { ...base, available: Boolean(h), hotel: h ? { id, name: h.name, cityCode: h.cityCode, countryCode: h.countryCode, starClass: h.starClass, averageRating: h.averageRating, reviewCount: h.reviewCount, image: h.imageUrls?.[0] ?? null } : null };
      }
      const it: any = itineraryById.get(id);
      if (!it) return { ...base, available: false, itinerary: null };
      const cities: string[] = [];
      for (const d of it.days ?? []) if (cities[cities.length - 1] !== d.cityCode) cities.push(d.cityCode);
      const image = (it.days ?? []).flatMap((d: any) => (d.activities ?? []).flatMap((a: any) => a.images ?? []))[0] ?? null;
      return { ...base, available: true, itinerary: { id, title: it.title, countryCodes: it.countryCodes, startDate: new Date(it.startDate).toISOString().slice(0, 10), dayCount: it.days?.length ?? 0, cities, image, author: it.ownerId?.name ?? 'Traveller' } };
    });
    const count = (t: FavouriteType) => counts.find((c: any) => c._id === t)?.count ?? 0;
    return { items, page, limit, totalItems, totalPages: Math.ceil(totalItems / limit), counts: { hotel: count(FavouriteType.HOTEL), itinerary: count(FavouriteType.ITINERARY) } };
  }
}
