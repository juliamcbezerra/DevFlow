import { BadRequestException, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { S3Client } from '@aws-sdk/client-s3';
import multerS3 from 'multer-s3';
import { randomUUID } from 'node:crypto';
import { UploadController } from './upload.controller';
import { S3Service } from './s3.service';

const ALLOWED_DIRECTORIES = new Set([
  'profile-pictures',
  'user-banners',
  'project-images',
  'project-banners',
  'posts',
  'comments',
  'message-images',
]);

const ALLOWED_MIME_TO_EXT = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const SAFE_OBJECT_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const region = configService.get<string>('BUCKET_REGION') || '';
        const accessKeyId = configService.get<string>('AWS_ACCESS_KEY') || '';
        const secretAccessKey = configService.get<string>('AWS_SECRET_KEY') || '';
        const bucket = configService.get<string>('BUCKET_NAME') || '';

        const s3Client = new S3Client({
          region: region || 'us-east-1',
          credentials: { accessKeyId, secretAccessKey },
        });

        return {
          limits: {
            fileSize: 5 * 1024 * 1024,
            files: 1,
          },
          fileFilter: (_req, file, cb) => {
            if (!ALLOWED_MIME_TO_EXT.has(file.mimetype)) {
              return cb(
                new BadRequestException(
                  'Tipo de arquivo não suportado. Envie apenas JPEG, PNG, WebP ou GIF.',
                ),
                false,
              );
            }
            return cb(null, true);
          },
          storage: multerS3({
            s3: s3Client,
            bucket,
            contentType: (_req, file, cb) => {
              cb(null, file.mimetype);
            },
            metadata: (_req, file, cb) => {
              cb(null, { fieldName: file.fieldname });
            },
            key: (req: any, file, cb) => {
              if (!region || !accessKeyId || !secretAccessKey || !bucket) {
                return cb(new BadRequestException('Configuração S3 ausente no servidor.'));
              }

              const folderType = req.params?.folder;
              const objectId = req.query?.objectId;

              if (typeof folderType !== 'string' || !ALLOWED_DIRECTORIES.has(folderType)) {
                return cb(new BadRequestException('Pasta de upload inválida.'));
              }

              const ext = ALLOWED_MIME_TO_EXT.get(file.mimetype);
              if (!ext) {
                return cb(new BadRequestException('Tipo de arquivo inválido.'));
              }

              const fileName = `${randomUUID()}${ext}`;
              let finalPath = `${folderType}/${fileName}`;

              if (folderType === 'posts' && objectId !== undefined) {
                if (typeof objectId !== 'string' || !SAFE_OBJECT_ID_REGEX.test(objectId)) {
                  return cb(new BadRequestException('objectId inválido.'));
                }
                finalPath = `${folderType}/${objectId}/${fileName}`;
              }

              return cb(null, finalPath);
            },
          }),
        };
      },
    }),
  ],
  controllers: [UploadController],
  providers: [S3Service],
  exports: [S3Service],
})
export class UploadModule {}