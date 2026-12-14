import { 
  Controller, 
  Post, 
  UploadedFile, 
  UseInterceptors, 
  UseGuards,
  BadRequestException 
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { 
  ApiBearerAuth,
  ApiBody, 
  ApiConsumes, 
  ApiOperation, 
  ApiTags, 
  ApiQuery, 
  ApiParam,
  ApiOkResponse,
  ApiBadRequestResponse
} from '@nestjs/swagger';
import type { FileS3 } from './file-s3.interface';
import { JwtGuard } from '../modules/jwt/jwt.guard';

@ApiTags('Upload de Arquivos')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('uploads')
export class UploadController {
  @Post(':folder')
  @ApiOperation({ 
    summary: 'Upload de arquivo para S3',
    description: 'Faz upload de uma imagem (máx. 5MB) para o bucket S3 em uma pasta específica. Retorna a URL pública e a chave do arquivo.'
  })
  @ApiParam({ 
    name: 'folder', 
    enum: ['profile-pictures', 'user-banners', 'project-images', 'project-banners', 'posts', 'comments', 'message-images'],
    description: 'Pasta de destino no S3',
    example: 'posts'
  })
  @ApiQuery({ 
    name: 'objectId', 
    required: false, 
    description: 'ID do post ou projeto para organizar arquivos em subpastas',
    example: 'clh7x9j8z0000qhxt5z5z5z5z'
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    description: 'Arquivo a ser enviado',
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Arquivo de imagem (PNG, JPG, GIF, WebP)'
        },
      },
      required: ['file']
    },
  })
  @ApiOkResponse({
    description: 'Upload realizado com sucesso',
    schema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          example: 'Upload realizado com sucesso'
        },
        url: {
          type: 'string',
          example: 'https://bucket-name.s3.us-east-1.amazonaws.com/posts/uuid-123.jpg',
          description: 'URL pública do arquivo no S3'
        },
        key: {
          type: 'string',
          example: 'posts/uuid-123.jpg',
          description: 'Chave/caminho do arquivo no S3'
        }
      }
    }
  })
  @ApiBadRequestResponse({
    description: 'Erro no upload',
    schema: {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: 400 },
        message: { type: 'string', example: 'Nenhum arquivo enviado.' },
        error: { type: 'string', example: 'Bad Request' }
      }
    }
  })
  @UseInterceptors(FileInterceptor('file'))
  uploadFile(@UploadedFile() file: FileS3) {
    if (!file) {
      throw new BadRequestException('Nenhum arquivo enviado.');
    }

    return {
      message: 'Upload realizado com sucesso',
      url: file.location,
      key: file.key,
    };
  }
}