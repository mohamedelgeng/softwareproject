import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
@Schema({timestamps:true,collection:'hotel_reviews'})
export class HotelReview {
  @Prop({required:true,type: SchemaTypes.ObjectId,ref:'Hotel',index:true}) hotelId!:Types.ObjectId;
  @Prop({required:true,type: SchemaTypes.ObjectId,ref:'User',index:true}) userId!:Types.ObjectId;
  @Prop({required:true,type: SchemaTypes.ObjectId,ref:'Booking',unique:true,index:true}) bookingId!:Types.ObjectId;
  @Prop({required:true,min:1,max:5}) rating!:number;
  @Prop({type:String,trim:true,maxlength:1000,default:''}) text!:string;
  @Prop({default:false,index:true}) hidden!:boolean;
  /** HTL-26: the hotel's public answer, written by its moderator. */
  @Prop({type:{text:{type:String,trim:true,maxlength:1000},repliedAt:Date,repliedBy:{type:SchemaTypes.ObjectId,ref:'User'}},default:null,_id:false}) reply!:{text:string;repliedAt:Date;repliedBy:Types.ObjectId}|null;
}
export const HotelReviewSchema=SchemaFactory.createForClass(HotelReview);
