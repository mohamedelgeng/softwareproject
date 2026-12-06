import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Error as MongooseError } from 'mongoose';

type ErrorPayload = {
  statusCode: number;
  timestamp: string;
  path: string;
  message: string | string[];
};

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    // A malformed ID in a query (e.g. a path parameter that is not an ObjectId) is a client
    // error, not a server fault.
    const isCastError = exception instanceof MongooseError.CastError;
    const statusCode =
      exception instanceof HttpException
        ? exception.getStatus()
        : isCastError
          ? HttpStatus.BAD_REQUEST
          : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[] = 'Internal server error';

    if (isCastError) {
      message = `"${exception.path}" is not a valid ID.`;
    } else if (
      exception instanceof HttpException &&
      // Client errors, plus the deliberate 502/503 messages written for users (e.g. "Stripe could
      // not start this payment"). Unexpected errors keep the generic message below.
      (statusCode < 500 || statusCode === HttpStatus.BAD_GATEWAY || statusCode === HttpStatus.SERVICE_UNAVAILABLE)
    ) {
      if (statusCode >= 500) this.logger.warn(`${statusCode} ${request.method} ${request.url}`);
      const exceptionResponse = exception.getResponse();
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null &&
        'message' in exceptionResponse
      ) {
        const responseMessage = exceptionResponse.message;
        if (
          typeof responseMessage === 'string' ||
          (Array.isArray(responseMessage) &&
            responseMessage.every((item) => typeof item === 'string'))
        ) {
          message = responseMessage;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
    } else {
      this.logger.error('An unexpected non-Error exception was thrown.');
    }

    const payload: ErrorPayload = {
      statusCode,
      timestamp: new Date().toISOString(),
      path: request.url,
      message,
    };

    response.status(statusCode).json(payload);
  }
}
