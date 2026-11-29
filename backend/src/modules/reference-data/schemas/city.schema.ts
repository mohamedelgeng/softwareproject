import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { CITY_CODE_MAX_LENGTH, CITY_CODE_PATTERN } from '../city-code';

@Schema({ collection: 'cities', versionKey: false })
export class City {
  /** Official `city_id`, e.g. `cairo` or `new_york`. */
  @Prop({ required: true, trim: true, lowercase: true, maxlength: CITY_CODE_MAX_LENGTH, match: CITY_CODE_PATTERN, unique: true })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 2, maxlength: 2, index: true })
  countryCode!: string;
}

export const CitySchema = SchemaFactory.createForClass(City);
CitySchema.index({ countryCode: 1, name: 1 });
