import {
  Controller,
  Get,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Connection, STATES } from 'mongoose';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly connection: Connection,
  ) {}

  @Get()
  @ApiOkResponse({ description: 'The API and MongoDB connection are ready.' })
  @ApiServiceUnavailableResponse({
    description: 'The MongoDB connection is not ready.',
  })
  getHealth(): { status: 'ok'; database: 'connected' } {
    if (this.connection.readyState !== STATES.connected) {
      throw new ServiceUnavailableException('Database connection is not ready.');
    }

    return { status: 'ok', database: 'connected' };
  }
}
