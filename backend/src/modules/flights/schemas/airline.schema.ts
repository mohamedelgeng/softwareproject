import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';

export enum AirlineStatus {
  ACTIVE = 'active',
  DEACTIVATED = 'deactivated',
}

export class CancellationTier {
  @Prop({ required: true, min: 0 })
  daysBeforeDeparture!: number;

  @Prop({ required: true, min: 0, max: 100 })
  refundPercentage!: number;
}

@Schema({ timestamps: true, collection: 'airlines' })
export class Airline {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name!: string;

  @Prop({ required: true, trim: true, uppercase: true, minlength: 2, maxlength: 4, unique: true })
  code!: string;

  @Prop({ type: String, default: null })
  logoUrl!: string | null;

  @Prop({ type: String, default: null })
  moderatorUserId!: string | null;

  @Prop({ required: true, enum: AirlineStatus, default: AirlineStatus.ACTIVE, index: true })
  status!: AirlineStatus;

  @Prop({ type: Number, min: 0, default: 0 })
  extraBagPrice!: number;

  @Prop({ type: Number, min: 0, default: 0 })
  maxExtraBags!: number;

  @Prop({ type: [Object], default: [] })
  cancellationTiers!: CancellationTier[];
}

export const AirlineSchema = SchemaFactory.createForClass(Airline);
