import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'countries', versionKey: false })
export class Country {
  @Prop({ required: true, trim: true, uppercase: true, minlength: 2, maxlength: 2, unique: true })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name!: string;

  /** ISO 4217 code of the country's currency, from countries.csv. */
  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3 })
  currency!: string;
}

export const CountrySchema = SchemaFactory.createForClass(Country);
