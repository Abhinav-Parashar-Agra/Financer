/**
 * Central error handler. Converts AppError, Zod errors, JSON parser errors,
 * Prisma errors and raw pg errors into a consistent, non-leaking JSON envelope:
 *
 *   { success: false, error: { code, message, requestId, details? } }
 *
 * Stack traces, SQL, connection strings and internal paths never leave the server.
 */
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { ErrorCodes, isAppError, type ErrorCode } from '../errors/AppError.js';
import { Prisma } from '../generated/prisma/client.js';
import type { Logger } from '../lib/logger.js';

interface ClassifiedError {
  statusCode: number;
  code: ErrorCode;
  message: string;
}

function rawErrorCode(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const value = (error as { code?: unknown }).code;
    return typeof value === 'string' ? value : '';
  }
  return '';
}

const DATABASE_UNAVAILABLE: ClassifiedError = {
  statusCode: 503,
  code: ErrorCodes.DATABASE_UNAVAILABLE,
  message: 'The database is temporarily unavailable. Please retry shortly.',
};
const SCHEMA_NOT_READY: ClassifiedError = {
  statusCode: 503,
  code: ErrorCodes.SCHEMA_NOT_READY,
  message: 'Database schema is not ready. Run the project migrations and retry.',
};
const CONFLICT_GENERIC: ClassifiedError = {
  statusCode: 409,
  code: ErrorCodes.CONFLICT,
  message: 'A record with these details already exists.',
};
const CONSTRAINT_GENERIC: ClassifiedError = {
  statusCode: 409,
  code: ErrorCodes.CONSTRAINT_VIOLATION,
  message: 'The request violates a data integrity rule.',
};
const RETRYABLE_CONFLICT: ClassifiedError = {
  statusCode: 409,
  code: ErrorCodes.CONFLICT,
  message: 'The request conflicted with another operation. Please retry.',
};

export function classifyKnownError(error: unknown): ClassifiedError | null {
  const rawCode = rawErrorCode(error);
  const prismaCode =
    error instanceof Prisma.PrismaClientKnownRequestError
      ? error.code
      : /^P\d{4}$/.test(rawCode)
        ? rawCode
        : '';

  switch (prismaCode) {
    case 'P2002':
      return CONFLICT_GENERIC;
    case 'P2003':
      return CONSTRAINT_GENERIC;
    case 'P2004':
      return CONSTRAINT_GENERIC;
    case 'P2025':
      return { statusCode: 404, code: ErrorCodes.NOT_FOUND, message: 'The requested record was not found.' };
    case 'P2000':
    case 'P2005':
    case 'P2006':
    case 'P2007':
    case 'P2023':
      return {
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'The request contains a value that is not valid for this field.',
      };
    case 'P2009':
    case 'P2010':
    case 'P2011':
    case 'P2012':
    case 'P2019':
      return {
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'The request could not be applied because a value is invalid.',
      };
    case 'P2021':
    case 'P2022':
      return SCHEMA_NOT_READY;
    case 'P1000':
    case 'P1001':
    case 'P1002':
    case 'P1003':
    case 'P1008':
    case 'P1010':
    case 'P1011':
    case 'P1017':
    case 'P2024':
      return DATABASE_UNAVAILABLE;
    case 'P2034':
      return RETRYABLE_CONFLICT;
    default:
      break;
  }

  // Raw PostgreSQL SQLSTATE codes (pg driver errors or surfaced through the adapter).
  switch (rawCode) {
    case '23505':
      return CONFLICT_GENERIC;
    case '23503':
    case '23514':
    case '23P01':
      return CONSTRAINT_GENERIC;
    case '23502':
    case '22001':
    case '22P02':
    case '22003':
    case '22007':
    case '22008':
      return {
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'The request contains a value that is not valid for this field.',
      };
    case '42P01':
    case '42703':
    case '3F000':
      return SCHEMA_NOT_READY;
    case '40001':
    case '40P01':
      return RETRYABLE_CONFLICT;
    case '57014':
      return {
        statusCode: 503,
        code: ErrorCodes.DATABASE_UNAVAILABLE,
        message: 'The database query timed out. Please retry shortly.',
      };
    case '53300':
    case '57P01':
    case '57P02':
    case '57P03':
    case '08000':
    case '08001':
    case '08003':
    case '08004':
    case '08006':
    case 'ECONNREFUSED':
    case 'ECONNRESET':
    case 'ETIMEDOUT':
    case 'EPIPE':
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
    case 'READINESS_TIMEOUT':
      return DATABASE_UNAVAILABLE;
    default:
      break;
  }

  if (
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError
  ) {
    return DATABASE_UNAVAILABLE;
  }
  if (error instanceof Prisma.PrismaClientValidationError) {
    return {
      statusCode: 500,
      code: ErrorCodes.INTERNAL_ERROR,
      message: 'An unexpected error occurred.',
    };
  }
  return null;
}

interface BodyParserError {
  type?: string;
  status?: number;
  statusCode?: number;
}

function classifyBodyParserError(error: unknown): ClassifiedError | null {
  if (typeof error !== 'object' || error === null) return null;
  const candidate = error as BodyParserError;
  switch (candidate.type) {
    case 'entity.parse.failed':
      return { statusCode: 400, code: ErrorCodes.INVALID_JSON, message: 'Request body contains invalid JSON.' };
    case 'entity.too.large':
      return { statusCode: 413, code: ErrorCodes.PAYLOAD_TOO_LARGE, message: 'Request body is too large.' };
    case 'encoding.unsupported':
    case 'charset.unsupported':
      return {
        statusCode: 400,
        code: ErrorCodes.VALIDATION_ERROR,
        message: 'Unsupported request encoding.',
      };
    case 'request.aborted':
      return { statusCode: 400, code: ErrorCodes.VALIDATION_ERROR, message: 'Request was aborted.' };
    default:
      return null;
  }
}

function sendError(
  res: Response,
  requestId: string,
  statusCode: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
): void {
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      requestId,
      ...(details !== undefined ? { details } : {}),
    },
  });
}

export function createErrorHandler(logger: Logger) {
  return function errorHandler(
    error: unknown,
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    if (res.headersSent) {
      next(error);
      return;
    }
    const requestId = req.requestId ?? 'unknown';

    if (isAppError(error)) {
      if (error.statusCode >= 500) {
        logger.error(
          { requestId, code: error.code, statusCode: error.statusCode, error },
          'request failed with server error',
        );
      } else {
        logger.debug(
          { requestId, code: error.code, statusCode: error.statusCode },
          'request rejected by application error',
        );
      }
      sendError(res, requestId, error.statusCode, error.code, error.message, error.details);
      return;
    }

    if (error instanceof ZodError) {
      sendError(res, requestId, 400, ErrorCodes.VALIDATION_ERROR, 'Request validation failed.', {
        issues: error.issues.map((issue) => ({
          path: issue.path.map(String).join('.'),
          message: issue.message,
          code: issue.code,
        })),
      });
      return;
    }

    const parserError = classifyBodyParserError(error);
    if (parserError) {
      sendError(res, requestId, parserError.statusCode, parserError.code, parserError.message);
      return;
    }

    const classified = classifyKnownError(error);
    if (classified) {
      if (classified.statusCode >= 500) {
        logger.error(
          { requestId, code: classified.code, error },
          'database/service dependency error',
        );
      } else {
        logger.debug({ requestId, code: classified.code }, 'request rejected by data constraint');
      }
      sendError(res, requestId, classified.statusCode, classified.code, classified.message);
      return;
    }

    // Unknown exception: full details go to server logs only, never to the client.
    logger.error({ requestId, error }, 'unhandled request error');
    sendError(
      res,
      requestId,
      500,
      ErrorCodes.INTERNAL_ERROR,
      'An unexpected error occurred. The request was not completed.',
    );
  };
}
