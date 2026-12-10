import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, SchemaTypes, Types } from 'mongoose';
@Schema({ timestamps: true, collection: 'blog_comments' })
export class BlogComment {
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'BlogPost', index: true }) postId!: Types.ObjectId;
  @Prop({ required: true, type: SchemaTypes.ObjectId, ref: 'User', index: true }) authorId!: Types.ObjectId;
  @Prop({ required: true, trim: true, minlength: 1, maxlength: 500 }) body!: string;
  @Prop({ default: false, index: true }) hidden!: boolean;
}
export type BlogCommentDocument = HydratedDocument<BlogComment>;
export const BlogCommentSchema = SchemaFactory.createForClass(BlogComment);
BlogCommentSchema.index({ postId: 1, createdAt: 1 });
