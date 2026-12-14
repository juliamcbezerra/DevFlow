import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';

@Injectable()
export class S3Service {
  private s3Client: S3Client | null = null;
  private bucketName: string | null = null;

  constructor(private readonly configService: ConfigService) {}

  private ensureClient(): { client: S3Client; bucket: string } {
    if (this.s3Client && this.bucketName) {
      return { client: this.s3Client, bucket: this.bucketName };
    }

    const region = this.configService.get<string>('BUCKET_REGION');
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_KEY');
    const bucket = this.configService.get<string>('BUCKET_NAME');

    if (!region || !accessKeyId || !secretAccessKey || !bucket) {
      throw new ServiceUnavailableException('Configuração S3 ausente no servidor.');
    }

    this.s3Client = new S3Client({
      region,
      credentials: { accessKeyId, secretAccessKey },
    });
    this.bucketName = bucket;

    return { client: this.s3Client, bucket: this.bucketName };
  }

  async deleteFile(fileKey: string): Promise<void> {
    const { client, bucket } = this.ensureClient();
    const command = new DeleteObjectCommand({
      Bucket: bucket,
      Key: fileKey,
    });

    await client.send(command);
  }

  // Helper para extrair a key da URL completa do S3
  extractKeyFromUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return decodeURIComponent(urlObj.pathname.substring(1));
    } catch {
      return url;
    }
  }
}