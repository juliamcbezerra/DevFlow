import { Controller, Get, Post, Delete, Body, Param, UseGuards, Req, Query, Patch } from '@nestjs/common';
import { ProjectService } from './project.service';
import { JwtGuard } from '../jwt/jwt.guard';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { AcceptInviteDto, InviteUserDto } from './dto/invite-user.dto';

@UseGuards(JwtGuard)
@Controller('projects')
export class ProjectController {
  constructor(private readonly projectService: ProjectService) {}

  @Get()
  findAll(@Req() req: any, @Query('type') type: 'foryou' | 'following') {
    return this.projectService.findAllSmart(req.user.id, type);
  }

  @Post('/create')
  create(@Body() dto: CreateProjectDto, @Req() req: any) {
    return this.projectService.create(req.user.id, dto);
  }

  @Get('user/:username')
  findByUser(@Param('username') username: string, @Req() req: any) {
    return this.projectService.findAllByUser(username, req.user.id);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: any) {
    return this.projectService.findOne(id, req.user.id);
  }

  // Rotas de Convite
  @Post(':id/invite')
  invite(@Param('id') id: string, @Body() body: InviteUserDto, @Req() req: any) {
    return this.projectService.inviteUser(id, req.user.id, body.username, body.role);
  }

  @Post(':id/accept-invite')
  acceptInvite(@Param('id') id: string, @Body() body: AcceptInviteDto, @Req() req: any) {
    return this.projectService.acceptInvite(req.user.id, id, body.notificationId);
  }

  @Post(':id/join')
  join(@Param('id') id: string, @Req() req: any) {
    return this.projectService.joinProject(id, req.user.id);
  }

  @Delete(':id/leave')
  leave(@Param('id') id: string, @Req() req: any) {
    return this.projectService.leaveProject(id, req.user.id);
  }

  @Get(':id/members')
  getMembers(@Param('id') id: string, @Req() req: any) {
    return this.projectService.getMembers(id, req.user.id);
  }

  @Delete(':id/members/:memberId')
  removeMember(@Param('id') id: string, @Param('memberId') memberId: string, @Req() req: any) {
    return this.projectService.removeMember(id, req.user.id, memberId);
  }

  @Delete(':id')
  delete(@Param('id') id: string, @Req() req: any) {
    return this.projectService.deleteProject(id, req.user.id);
  }

  @Get('tags/popular')
  getTags() {
    return this.projectService.getPopularTags();
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateProjectDto, @Req() req: any) {
    return this.projectService.update(id, req.user.id, dto);
  }
}