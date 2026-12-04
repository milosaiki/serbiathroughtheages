import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ApiError } from '@srb/contracts';
import type { Response } from 'express';
import {
  ConflictError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthenticatedError,
  ValidationError,
} from '../errors/domain-errors.js';

const INTERNAL = 'Internal error';

function apiError(
  statusCode: number,
  message: string,
  extra: Partial<ApiError> = {},
): ApiError {
  return {
    statusCode,
    error: STATUS_CODES[statusCode] ?? 'Error',
    message,
    ...extra,
  };
}

type PrismaKnownError = Error & { code: string; meta?: unknown };

/** Duck-typed so the filter does not depend on the generated client. */
function isPrismaKnownError(error: unknown): error is PrismaKnownError {
  if (
    !(error instanceof Error) ||
    error.name !== 'PrismaClientKnownRequestError'
  ) {
    return false;
  }
  return typeof (error as Partial<PrismaKnownError>).code === 'string';
}

/**
 * True only when the P2002 metadata names a unique constraint that is not the primary key (e.g. an
 * era's `sort`). Unknown metadata counts as the id, the case content creates race into.
 */
function violatesNonIdUnique(meta: unknown): boolean {
  const text = JSON.stringify(meta ?? {});
  const fields = /"(?:target|fields)":\s*(\[[^\]]*\]|"[^"]*")/.exec(text)?.[1];
  if (fields === undefined) {
    return false;
  }
  return !/"id"|_pkey/.test(fields);
}

/** http-errors style errors (for example from body-parser) that are explicitly safe to expose. */
function exposedClientError(
  error: unknown,
): { status: number; message: string } | null {
  if (!(error instanceof Error)) {
    return null;
  }
  const candidate = error as Error & { status?: unknown; expose?: unknown };
  if (typeof candidate.status !== 'number' || candidate.expose !== true) {
    return null;
  }
  if (candidate.status < 400 || candidate.status >= 500) {
    return null;
  }
  return { status: candidate.status, message: candidate.message };
}

function httpExceptionMessage(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return response;
  }
  const message = (response as { message?: unknown }).message;
  if (typeof message === 'string') {
    return message;
  }
  if (Array.isArray(message)) {
    return message.map(String).join('; ');
  }
  return exception.message;
}

/** Maps every thrown value to the contract's ApiError body. Never leaks internals on 5xx. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);

    if (body.statusCode >= 500) {
      this.logger.error(
        exception instanceof Error
          ? (exception.stack ?? exception.message)
          : String(exception),
      );
    }
    if (response.headersSent) {
      return;
    }
    response.status(body.statusCode).json(body);
  }

  toApiError(exception: unknown): ApiError {
    if (exception instanceof ValidationError) {
      return apiError(400, exception.message, {
        issues: [...exception.issues],
        ...(exception.code ? { code: exception.code } : {}),
      });
    }
    if (exception instanceof NotFoundError) {
      return apiError(404, exception.message);
    }
    if (exception instanceof ConflictError) {
      return apiError(409, exception.message, {
        ...(exception.references
          ? { references: [...exception.references] }
          : {}),
        ...(exception.code ? { code: exception.code } : {}),
      });
    }
    if (exception instanceof UnauthenticatedError) {
      return apiError(401, exception.message);
    }
    if (exception instanceof ServiceUnavailableError) {
      return apiError(503, exception.message);
    }
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }
    if (isPrismaKnownError(exception)) {
      return this.fromPrismaError(exception);
    }
    const exposed = exposedClientError(exception);
    if (exposed) {
      return apiError(exposed.status, exposed.message);
    }
    return apiError(500, INTERNAL);
  }

  private fromHttpException(exception: HttpException): ApiError {
    const status = exception.getStatus();
    if (status >= 500) {
      return apiError(status, INTERNAL);
    }
    return apiError(status, httpExceptionMessage(exception));
  }

  private fromPrismaError(error: PrismaKnownError): ApiError {
    switch (error.code) {
      case 'P2002':
        return apiError(
          409,
          'A record with the same unique value already exists',
          violatesNonIdUnique(error.meta) ? {} : { code: 'id_taken' },
        );
      case 'P2003':
        return apiError(409, 'The record is referenced by other records');
      case 'P2025':
        return apiError(404, 'Not found');
      default:
        return apiError(500, INTERNAL);
    }
  }
}
