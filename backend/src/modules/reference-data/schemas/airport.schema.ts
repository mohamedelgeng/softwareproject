import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { CITY_CODE_MAX_LENGTH, CITY_CODE_PATTERN } from '../city-code';

@Schema({ collection: 'airports', versionKey: false })
export class Airport {
  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3, unique: true })
  iataCode!: string;

  @Prop({ required: true, trim: true, maxlength: 150 })
  name!: string;

  /** Official `city_id` of the city this airport serves, e.g. `new_york`. */
  @Prop({ required: true, trim: true, lowercase: true, maxlength: CITY_CODE_MAX_LENGTH, match: CITY_CODE_PATTERN, index: true })
  cityCode!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 2, maxlength: 2, index: true })
  countryCode!: string;

  @Prop({ required: true, trim: true })
  timeZone!: string;
}

export const AirportSchema = SchemaFactory.createForClass(Airport);
AirportSchema.index({ cityCode: 1, iataCode: 1 });
