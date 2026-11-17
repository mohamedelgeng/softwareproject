import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import * as Joi from 'joi';
import { AppModule } from './app.module';
import { AccountsService } from './modules/accounts/accounts.service';

async function seedAdmin(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const config = app.get(ConfigService);
    const adminConfig = {
      ADMIN_NAME: config.get<string>('ADMIN_NAME'),
      ADMIN_EMAIL: config.get<string>('ADMIN_EMAIL'),
      ADMIN_PASSWORD: config.get<string>('ADMIN_PASSWORD'),
    };
    const validation = Joi.object({
      ADMIN_NAME: Joi.string().trim().min(1).max(100).required(),
      ADMIN_EMAIL: Joi.string().trim().email().max(254).required(),
      ADMIN_PASSWORD: Joi.string()
        .min(8)
        .max(128)
        .pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)
        .required(),
    }).validate(adminConfig);

    if (validation.error) {
      const invalidFields = [
        ...new Set(validation.error.details.map((detail) => String(detail.path[0]))),
      ].join(', ');
      throw new Error(
        `Missing or invalid settings: ${invalidFields}. Set them in the root .env; ADMIN_PASSWORD must be 8-128 characters and include a letter and a number.`,
      );
    }

    const result = await app.get(AccountsService).seedAdmin({
      name: validation.value.ADMIN_NAME,
      email: validation.value.ADMIN_EMAIL,
      password: validation.value.ADMIN_PASSWORD,
    });

    console.log(
      result === 'created'
        ? '[admin-seed] Initial admin account created.'
        : '[admin-seed] An admin with this email already exists; no changes were made.',
    );
  } finally {
    await app.close();
  }
}

void seedAdmin().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error.';
  console.error(`[admin-seed] Failed: ${message}`);
  process.exitCode = 1;
});
