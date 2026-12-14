import { Controller, Get, UseGuards, Req, Query } from '@nestjs/common';
import { JwtGuard } from 'src/modules/jwt/jwt.guard';
import { FeedService } from './feed.service';
import { GetFeedDto } from './dto/get-feed.dto';

@Controller('feed')
export class FeedController {
  constructor(private readonly feedService: FeedService) {}

  // Retorna o feed de posts dos projetos seguidos pelo usuário
  @UseGuards(JwtGuard)
  @Get()
  async getFeed(@Query() query: GetFeedDto, @Req() req: any) {
    return this.feedService.getFeed({
      userId: req.user.id,
      cursor: query.cursor || null,
      limit: query.limit ?? 20,
    });
  }

  @UseGuards(JwtGuard)
  @Get('following')
  async getFollowing(@Query() query: GetFeedDto, @Req() req: any) {
    return this.feedService.getFollowingFeed({
      userId: req.user.id,
      limit: query.limit ?? 20,
      cursor: query.cursor || null,
    });
  }
}