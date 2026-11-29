import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { CITY_CODE_MAX_LENGTH, CITY_CODE_PATTERN } from '../city-code';

@Schema({ collection: 'attractions', versionKey: false })
export class Attraction {
  /** Official `attraction_id`, e.g. `att-1`. */
  @Prop({ required: true, trim: true, maxlength: 40, unique: true })
  attractionId!: string;

  @Prop({ required: true, trim: true, maxlength: 150 })
  name!: string;

  /** Official `city_id` of the attraction's city. */
  @Prop({ required: true, trim: true, lowercase: true, maxlength: CITY_CODE_MAX_LENGTH, match: CITY_CODE_PATTERN, index: true })
  cityCode!: string;
}

export const AttractionSchema = SchemaFactory.createForClass(Attraction);
