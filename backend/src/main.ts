import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import * as express from 'express';
import { resolve } from 'node:path';

async function bootstrap(): Promise<void> {
  console.log('[backend] Starting...');
  console.log('[database] Connecting to MongoDB...');
  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn'],
    rawBody: true,
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const openApiConfig = new DocumentBuilder()
    .setTitle('Travel Planning and Booking Platform API')
    .setDescription('Milestone 1 REST API')
    .setVersion('1.0.0')
    .addCookieAuth('access_token', { type: 'apiKey', in: 'cookie' })
    .build();
  const openApiDocument = SwaggerModule.createDocument(app, openApiConfig);
  SwaggerModule.setup('docs', app, openApiDocument, {
    useGlobalPrefix: true,
    swaggerOptions: {
      withCredentials: true,
    },
  });

  const configService = app.get(ConfigService);
  const uploadDirectory = resolve(configService.get<string>('UPLOAD_DIR', 'uploads'));
  app.use('/uploads', express.static(uploadDirectory, { fallthrough: false, maxAge: '1d' }));
  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);
  console.log(`[backend] Ready at http://localhost:${port}/api`);
  console.log(`[docs] API documentation: http://localhost:${port}/api/docs`);
}

void bootstrap();
