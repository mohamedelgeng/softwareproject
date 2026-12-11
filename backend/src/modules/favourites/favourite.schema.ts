import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';

export enum FavouriteType { HOTEL = 'hotel', ITINERARY = 'itinerary' }

/** BON-02: a hotel or public itinerary a traveller saved. */
@Schema({ timestamps: { createdAt: true, updatedAt: false }, collection: 'favourites' })
export class Favourite {
  @Prop({ type: SchemaTypes.ObjectId, ref: 'User', required: true, index: true }) userId!: Types.ObjectId;
  @Prop({ required: true, enum: FavouriteType }) targetType!: FavouriteType;
  @Prop({ type: SchemaTypes.ObjectId, required: true }) targetId!: Types.ObjectId;
  createdAt!: Date;
}
export const FavouriteSchema = SchemaFactory.createForClass(Favourite);
FavouriteSchema.index({ userId: 1, targetType: 1, targetId: 1 }, { unique: true });
FavouriteSchema.index({ userId: 1, targetType: 1, createdAt: -1 });
