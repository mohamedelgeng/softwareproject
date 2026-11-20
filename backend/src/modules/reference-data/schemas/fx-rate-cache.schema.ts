import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
@Schema({timestamps:true,collection:'fx_rate_cache'})
export class FxRateCache {
  @Prop({required:true,unique:true,index:true,default:'USD'}) baseCurrency!:string;
  @Prop({required:true,index:true}) rateDate!:string;
  @Prop({required:false,index:true}) fetchedOn?:string;
  @Prop({required:true,type:Map,of:Number}) rates!:Map<string,number>;
}
export const FxRateCacheSchema=SchemaFactory.createForClass(FxRateCache);
