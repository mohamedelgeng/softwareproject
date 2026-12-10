import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { UserRole } from '../accounts/schemas/user.schema';
import { AuthGuard } from '../auth/auth.guard';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { AdminAuditService } from './admin-audit.service';
import { CreateContentReportDto, ResolveContentReportDto } from './dto/content-report.dto';
import { ContentReportsService } from './content-reports.service';
import { AdminAuditAction } from './schemas/admin-audit-event.schema';
import { ReportResolution, ReportTargetType } from './schemas/content-report.schema';
class ReportPageQuery { @Type(()=>Number) @IsInt() @Min(1) page=1; @Type(()=>Number) @IsInt() @Min(1) @Max(10) limit=10; }
@ApiTags('content-reports') @Controller()
export class ContentReportsController {
  constructor(private readonly reports:ContentReportsService,private readonly audit:AdminAuditService){}
  @Post('reports') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.USER) @ApiCookieAuth('access_token') @ApiOperation({summary:'[GEN-09] Report a post, comment, review or public itinerary once'}) create(@CurrentUser()u:AuthenticatedUser,@Body()dto:CreateContentReportDto){return this.reports.create(u.id,dto);}
  @Get('admin/reports') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN) @ApiCookieAuth('access_token') @ApiOperation({summary:'[GEN-10] List paginated open content reports'}) list(@Query()q:ReportPageQuery){return this.reports.listOpen(q.page,q.limit);}
  @Patch('admin/reports/:reportId') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN) @ApiCookieAuth('access_token') @ApiOperation({summary:'[GEN-10] Dismiss a report or hide/delete its content'}) async resolve(@CurrentUser()u:AuthenticatedUser,@Param('reportId')id:string,@Body()dto:ResolveContentReportDto){const report=await this.reports.resolve(u.id,id,dto.resolution);await this.audit.recordContentAction(u.id,`report:${report.targetType}`,String(report.targetId),AdminAuditAction.REPORT_RESOLVED);if(dto.resolution===ReportResolution.HIDDEN||dto.resolution===ReportResolution.DELETED)await this.audit.recordContentAction(u.id,report.targetType,String(report.targetId),dto.resolution===ReportResolution.HIDDEN?AdminAuditAction.CONTENT_HIDDEN:AdminAuditAction.CONTENT_DELETED);return report;}
  @Patch('admin/content/:type/:id') @UseGuards(AuthGuard,RolesGuard) @Roles(UserRole.ADMIN) @ApiCookieAuth('access_token') @ApiOperation({summary:'[GEN-10] Directly hide or delete reported content'}) async moderate(@CurrentUser()u:AuthenticatedUser,@Param('type')type:ReportTargetType,@Param('id')id:string,@Body()dto:ResolveContentReportDto){if(!Object.values(ReportTargetType).includes(type)||dto.resolution===ReportResolution.DISMISSED)throw new BadRequestException('Choose a content type and a resolution of hidden or deleted.');const result=await this.reports.moderate(type,id,dto.resolution,u.id);await this.audit.recordContentAction(u.id,type,id,dto.resolution===ReportResolution.HIDDEN?AdminAuditAction.CONTENT_HIDDEN:AdminAuditAction.CONTENT_DELETED);return result;}
}
