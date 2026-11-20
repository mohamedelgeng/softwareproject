import { BadRequestException, Controller, Post, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '../auth/auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../accounts/schemas/user.schema';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(private readonly config: ConfigService) {}

  @Post('images')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles(UserRole.USER, UserRole.ADMIN, UserRole.MODERATOR)
  @ApiCookieAuth('access_token')
  @UseInterceptors(FilesInterceptor('files', 5, {
    limits: { fileSize: 5 * 1024 * 1024, files: 5 },
    fileFilter: (_request: unknown, file: { mimetype: string }, callback: (error: Error | null, acceptFile: boolean) => void) => {
      if (!['image/jpeg', 'image/png'].includes(file.mimetype)) return callback(new BadRequestException('Only JPG and PNG images are accepted.'), false);
      callback(null, true);
    },
  }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { files: { type: 'array', items: { type: 'string', format: 'binary' } } } } })
  @ApiOperation({ summary: '[GEN-08] Upload up to five JPG or PNG images, 5 MB each' })
  upload(@UploadedFiles() files: Array<{ buffer: Buffer; originalname: string; mimetype: string; size: number }>) {
    if (!files?.length) throw new BadRequestException('Select at least one image to upload.');
    const uploadDirectory = resolve(this.config.get<string>('UPLOAD_DIR', 'uploads'));
    const invalid = files.filter((file) => {
      const signature = file.buffer.subarray(0, 8);
      return file.mimetype === 'image/png'
        ? !signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
        : !(signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff);
    });
    if (invalid.length) throw new BadRequestException('The selected file content is not a valid JPG or PNG image.');
    mkdirSync(uploadDirectory, { recursive: true });
    return { items: files.map((file) => {
      const filename = `${randomUUID()}${file.mimetype === 'image/png' ? '.png' : '.jpg'}`;
      writeFileSync(resolve(uploadDirectory, filename), file.buffer, { flag: 'wx' });
      return { url: `/uploads/${filename}`, originalName: file.originalname, contentType: file.mimetype, size: file.size };
    }) };
  }
}
