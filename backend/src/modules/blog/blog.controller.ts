import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { BlogService } from './blog.service';
import { AttachItineraryDto, CommentDto, CreatePostDto, ListPostsDto, UpdatePostDto } from './dto/blog.dto';
@ApiTags('blog') @Controller('blog')
export class BlogController {
  constructor(private readonly blog:BlogService){}
  @Get('posts') browse(@Query() q:ListPostsDto){return this.blog.browse(q);}
  @Get('authors/:authorId') @ApiOperation({summary:'[BLG-12, GEN-05] View a public author page'}) author(@Param('authorId') id:string,@Query()q:ListPostsDto){return this.blog.authorPage(id,q.page,q.limit);}
  @Get('posts/:postId') @ApiOperation({summary:'[BLG-02, GEN-05] View a published post with ten comments per page'}) getPost(@Param('postId')id:string,@Query()q:ListPostsDto){return this.blog.getPost(id,q.page,q.limit);}
  @Get('me/posts') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-03] List own posts, including drafts'}) mine(@CurrentUser()u:AuthenticatedUser,@Query()q:ListPostsDto){return this.blog.mine(u.id,q.page,q.limit);}
  @Get('me/posts/:postId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-03, BLG-04] Open one of your own posts, including drafts, for editing'}) minePost(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string){return this.blog.ownPost(u.id,id);}
  @Post('posts') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-01, BLG-08, BLG-10] Create a draft or published post'}) create(@CurrentUser()u:AuthenticatedUser,@Body()dto:CreatePostDto){return this.blog.create(u.id,dto);}
  @Patch('posts/:postId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') update(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string,@Body()dto:UpdatePostDto){return this.blog.update(u.id,id,dto);}
  @Patch('posts/:postId/itinerary') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-13] Attach one of your public itineraries to your post, or detach it with null'}) attachItinerary(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string,@Body()dto:AttachItineraryDto){return this.blog.attachItinerary(u.id,id,dto.itineraryId??null);}
  @Delete('posts/:postId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') remove(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string){return this.blog.remove(u.id,id);}
  @Post('posts/:postId/comments') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-05] Comment on a published post'}) comment(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string,@Body()dto:CommentDto){return this.blog.comment(u.id,id,dto.body);}
  @Patch('posts/:postId/comments/:commentId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') editComment(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string,@Param('commentId')commentId:string,@Body()dto:CommentDto){return this.blog.editComment(u.id,id,commentId,dto.body);}
  @Delete('posts/:postId/comments/:commentId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') deleteComment(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string,@Param('commentId')commentId:string){return this.blog.deleteComment(u.id,id,commentId);}
  @Post('posts/:postId/like') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[BLG-06] Like or unlike a post'}) like(@CurrentUser()u:AuthenticatedUser,@Param('postId')id:string){return this.blog.toggleLike(u.id,id);}
}
