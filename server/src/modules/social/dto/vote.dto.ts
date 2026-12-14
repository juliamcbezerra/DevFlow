// server/src/modules/social/dto/vote.dto.ts
import { IsInt, IsIn, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VoteDto {
  @ApiProperty({
    description: 'O valor do voto. 1 representa Upvote (positivo), -1 representa Downvote (negativo).',
    example: 1,
    enum: [1, -1],
  })
  @IsInt()
  @IsIn([1, -1], { message: 'O valor deve ser 1 (Upvote) ou -1 (Downvote)' })
  value: number;
}

export class PostVoteDto extends VoteDto {
  @ApiProperty({ description: 'ID do post', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  postId: string;
}

export class CommentVoteDto extends VoteDto {
  @ApiProperty({ description: 'ID do comentário', example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID()
  commentId: string;
}