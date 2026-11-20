import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

@Schema({ collection: 'currencies', versionKey: false })
export class Currency {
  @Prop({ required: true, trim: true, uppercase: true, minlength: 3, maxlength: 3, unique: true })
  code!: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  name!: string;

  @Prop({ required: true, trim: true, maxlength: 8 })
  symbol!: string;
}

export const CurrencySchema = SchemaFactory.createForClass(Currency);
