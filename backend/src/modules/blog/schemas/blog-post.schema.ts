import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
export enum BlogPostStatus { DRAFT = 'draft', PUBLISHED = 'published' }
@Schema({ timestamps: true, collection: 'blog_posts' })
export class BlogPost {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User', index: true }) authorId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 150, index: 'text' }) title!: string;
  @Prop({ required: true, maxlength: 50000 }) body!: string;
  @Prop({ required: true, enum: BlogPostStatus, default: BlogPostStatus.DRAFT, index: true }) status!: BlogPostStatus;
  @Prop({ type: [String], default: [], validate: (v:string[])=>v.length<=5, index: true }) tags!: string[];
  @Prop({ type: [String], default: [] }) images!: string[];
  @Prop({ type: [SchemaTypes.ObjectId], default: [] }) likes!: Types.ObjectId[];
  @Prop({ type: Number, default: 0, min: 0 }) commentCount!: number;
  @Prop({ default: false, index: true }) hidden!: boolean;
  /** BLG-13: an itinerary the author attached to the post. */
  @Prop({ type: SchemaTypes.ObjectId, ref: 'Itinerary', default: null }) itineraryId!: Types.ObjectId | null;
}
export type BlogPostDocument = HydratedDocument<BlogPost>;
export const BlogPostSchema = SchemaFactory.createForClass(BlogPost);
BlogPostSchema.index({ status: 1, hidden: 1, createdAt: -1 });
