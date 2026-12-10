import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BlogComment } from '../blog/schemas/blog-comment.schema';
import { BlogPost, BlogPostStatus } from '../blog/schemas/blog-post.schema';
import { HotelReview } from '../hotels/schemas/hotel-review.schema';
import { Itinerary, ItineraryVisibility } from '../itineraries/schemas/itinerary.schema';
import { Hotel } from '../hotels/schemas/hotel.schema';
import { ContentReport, ReportResolution, ReportStatus, ReportTargetType } from './schemas/content-report.schema';
@Injectable()
export class ContentReportsService {
  constructor(@InjectModel(ContentReport.name) private readonly reports:Model<ContentReport>,@InjectModel(BlogPost.name)private readonly posts:Model<BlogPost>,@InjectModel(BlogComment.name)private readonly comments:Model<BlogComment>,@InjectModel(HotelReview.name)private readonly reviews:Model<HotelReview>,@InjectModel(Itinerary.name)private readonly itineraries:Model<Itinerary>,@InjectModel(Hotel.name)private readonly hotels:Model<Hotel>){ }
  async create(reporterId:string,input:{targetType:ReportTargetType;targetId:string;reason:string}){if(!Types.ObjectId.isValid(input.targetId))throw new BadRequestException('Content ID must be valid.');const target=await this.target(input.targetType,input.targetId);if(!target)throw new NotFoundException('Content not found.');if(target.hidden||input.targetType===ReportTargetType.POST&&target.status!==BlogPostStatus.PUBLISHED||input.targetType===ReportTargetType.ITINERARY&&target.visibility!==ItineraryVisibility.PUBLIC)throw new NotFoundException('Content not found.');try{return await this.reports.create({reporterId:new Types.ObjectId(reporterId),targetType:input.targetType,targetId:new Types.ObjectId(input.targetId),reason:input.reason.trim()});}catch(e:any){if(e?.code===11000)throw new ConflictException('You have already reported this item.');throw e;}}
  async listOpen(page=1,limit=10){const filter={status:ReportStatus.OPEN};const [reports,totalItems]=await Promise.all([this.reports.find(filter).populate('reporterId','name email status').sort({createdAt:1}).skip((page-1)*limit).limit(limit).lean().exec(),this.reports.countDocuments(filter)]);const items=await Promise.all(reports.map(async(report:any)=>({...report,reporter:report.reporterId?.status==='deactivated'?{name:'Deleted user'}:report.reporterId,target:await this.reportedContent(report.targetType,String(report.targetId))})));return{items,page,limit,totalItems,totalPages:Math.ceil(totalItems/limit)};}
  async moderate(type:ReportTargetType,id:string,resolution:ReportResolution.HIDDEN|ReportResolution.DELETED,adminId?:string){
    if(!Types.ObjectId.isValid(id))throw new BadRequestException('Content ID must be valid.');
    const target=await this.applyModeration(type,id,resolution);
    await this.closeOpenReports(type,id,resolution,adminId);
    return{targetType:type,targetId:id,resolution,moderated:Boolean(target)};
  }
  async resolve(adminId:string,reportId:string,resolution:ReportResolution){
    if(!Types.ObjectId.isValid(reportId))throw new BadRequestException('Report ID must be valid.');
    const report=await this.reports.findOne({_id:reportId,status:ReportStatus.OPEN});
    if(!report)throw new NotFoundException('Open report not found.');
    if(resolution!==ReportResolution.DISMISSED)await this.applyModeration(report.targetType,String(report.targetId),resolution);
    report.status=ReportStatus.RESOLVED;report.resolution=resolution;report.resolvedBy=new Types.ObjectId(adminId);report.resolvedAt=new Date();await report.save();
    // Hidden or deleted content leaves nothing to review in the other open reports on it.
    if(resolution!==ReportResolution.DISMISSED)await this.closeOpenReports(report.targetType,String(report.targetId),resolution,adminId);
    return report;
  }
  private async closeOpenReports(type:ReportTargetType,id:string,resolution:ReportResolution,adminId?:string){
    await this.reports.updateMany({targetType:type,targetId:new Types.ObjectId(id),status:ReportStatus.OPEN},{$set:{status:ReportStatus.RESOLVED,resolution,resolvedBy:adminId?new Types.ObjectId(adminId):null,resolvedAt:new Date()}});
  }
  private async applyModeration(type:ReportTargetType,id:string,resolution:ReportResolution.HIDDEN|ReportResolution.DELETED){
    const target=await this.modelFor(type).findById(id);
    if(!target)throw new NotFoundException('Content not found.');
    const wasVisible=!(target as any).hidden;
    if(resolution===ReportResolution.HIDDEN){(target as any).hidden=true;await target.save();}
    else await target.deleteOne();
    if(type===ReportTargetType.COMMENT&&wasVisible)await this.posts.updateOne({_id:(target as any).postId,commentCount:{$gt:0}},{$inc:{commentCount:-1}});
    if(type===ReportTargetType.REVIEW&&wasVisible)await this.recalculateHotelRating(String((target as any).hotelId));
    return target;
  }
  private async recalculateHotelRating(hotelId:string){
    const [stats]=await this.reviews.aggregate([{$match:{hotelId:new Types.ObjectId(hotelId),hidden:false}},{$group:{_id:null,count:{$sum:1},average:{$avg:'$rating'}}}]);
    await this.hotels.updateOne({_id:hotelId},{$set:{reviewCount:stats?.count??0,averageRating:Math.round((stats?.average??0)*100)/100}});
  }
  private async target(type:ReportTargetType,id:string):Promise<any>{return this.modelFor(type).findById(id).lean();}
  private async reportedContent(type:ReportTargetType,id:string){const model=this.modelFor(type);const query=model.findById(id);if(type===ReportTargetType.POST)query.select('title body tags images authorId status hidden createdAt').populate('authorId','name status');else if(type===ReportTargetType.COMMENT)query.select('body postId authorId hidden createdAt').populate('authorId','name status');else if(type===ReportTargetType.REVIEW)query.select('rating text hotelId userId hidden createdAt').populate('userId','name status');else query.select('title countryCodes startDate visibility days ownerId hidden createdAt').populate('ownerId','name status');const item:any=await query.lean().exec();if(!item)return null;const user=type===ReportTargetType.REVIEW?item.userId:type===ReportTargetType.POST||type===ReportTargetType.COMMENT?item.authorId:item.ownerId;return{...item,author:user?.status==='deactivated'?{name:'Deleted user'}:user,authorId:undefined,userId:undefined,ownerId:undefined};}
  private modelFor(type:ReportTargetType):Model<any>{switch(type){case ReportTargetType.POST:return this.posts as Model<any>;case ReportTargetType.COMMENT:return this.comments as Model<any>;case ReportTargetType.REVIEW:return this.reviews as Model<any>;case ReportTargetType.ITINERARY:return this.itineraries as Model<any>;}}
}
