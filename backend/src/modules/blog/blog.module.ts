import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module';
import { User, UserSchema } from '../accounts/schemas/user.schema';
import { BlogPost, BlogPostSchema } from './schemas/blog-post.schema';
import { BlogComment, BlogCommentSchema } from './schemas/blog-comment.schema';
import { BlogController } from './blog.controller';
import { BlogService } from './blog.service';
import { ItinerariesModule } from '../itineraries/itineraries.module';

@Module({ imports:[AuthModule,ItinerariesModule,MongooseModule.forFeature([{name:BlogPost.name,schema:BlogPostSchema},{name:BlogComment.name,schema:BlogCommentSchema},{name:User.name,schema:UserSchema}])],controllers:[BlogController],providers:[BlogService],exports:[BlogService] })
export class BlogModule {}
