import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'cities', versionKey: false })
export class City {
  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3, unique: true })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 2, maxlength: 2, index: true })
  countryCode!: string;

  @Prop({ required: true, trim: true })
  timeZone!: string;
}

export const CitySchema = SchemaFactory.createForClass(City);
CitySchema.index({ countryCode: 1, name: 1 });
