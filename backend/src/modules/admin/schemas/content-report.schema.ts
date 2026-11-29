import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { SchemaTypes, Types } from 'mongoose';
export enum ReportTargetType { POST='post', COMMENT='comment', REVIEW='review', ITINERARY='itinerary' }
export enum ReportStatus { OPEN='open', RESOLVED='resolved' }
export enum ReportResolution { DISMISSED='dismissed', HIDDEN='hidden', DELETED='deleted' }
@Schema({timestamps:true,collection:'content_reports'})
export class ContentReport {
  @Prop({required:true,type: SchemaTypes.ObjectId,ref:'User',index:true}) reporterId!:Types.ObjectId;
  @Prop({required:true,enum:ReportTargetType}) targetType!:ReportTargetType;
  @Prop({required:true,type: SchemaTypes.ObjectId}) targetId!:Types.ObjectId;
  @Prop({required:true,trim:true,maxlength:500}) reason!:string;
  @Prop({required:true,enum:ReportStatus,default:ReportStatus.OPEN,index:true}) status!:ReportStatus;
  @Prop({type:String,enum:ReportResolution,default:null}) resolution!:ReportResolution|null;
  @Prop({type: SchemaTypes.ObjectId,ref:'User',default:null}) resolvedBy!:Types.ObjectId|null;
  @Prop({type:Date,default:null}) resolvedAt!:Date|null;
}
export const ContentReportSchema=SchemaFactory.createForClass(ContentReport);
ContentReportSchema.index({reporterId:1,targetType:1,targetId:1},{unique:true});
