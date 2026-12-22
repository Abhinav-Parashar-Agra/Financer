import { ApiError } from './api-client';

export interface DescribedApiError {
  message: string;
  code: string;
  fieldErrors: Record<string, string>;
  retryable: boolean;
  retryAfterSeconds?: number;
  kind: 'http' | 'network' | 'offline' | 'timeout' | 'aborted' | 'parse' | 'unknown';
  status?: number;
}

export function describeApiError(error: unknown): DescribedApiError {
  if (!(error instanceof ApiError)) {
    return {
      message: 'Something went wrong while talking to the server. Please try again.',
      code: 'UNKNOWN_ERROR',
      fieldErrors: {},
      retryable: true,
      kind: 'unknown',
    };
  }

  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = issue.path.split('.')[0];
    if (field && !fieldErrors[field]) {
      fieldErrors[field] = issue.message;
    }
  }

  if (error.kind === 'aborted') {
    return {
      message: error.message,
      code: error.code,
      fieldErrors,
      retryable: false,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.status === 401) {
    return {
      message:
        'The local Financer owner profile is unavailable. Check that PostgreSQL and the local backend are running, then retry.',
      code: error.code,
      fieldErrors,
      retryable: true,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.status === 429) {
    const wait = error.retryAfterSeconds;
    return {
      message:
        wait !== undefined
          ? `Too many requests. Please wait ${wait}s and try again.`
          : 'Too many requests. Please wait a moment and try again.',
      code: error.code,
      fieldErrors,
      retryable: true,
      retryAfterSeconds: wait,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.status === 503) {
    const readinessHint =
      error.code === 'SCHEMA_NOT_READY'
        ? 'Run the backend database migrations, then retry.'
        : 'Check that the local backend and PostgreSQL are running, then retry.';
    return {
      message: `${error.message} ${readinessHint}`,
      code: error.code,
      fieldErrors,
      retryable: true,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.status === 409) {
    const retryable = error.code === 'CONFLICT' || error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS';
    let message = error.message;
    if (error.code === 'IDEMPOTENCY_REQUEST_IN_PROGRESS') {
      message = `${error.message} Please retry — the same submission key will be reused.`;
    } else if (error.code === 'IDEMPOTENCY_KEY_REUSED') {
      message = `${error.message} Refresh the page and check whether the earlier attempt was saved before submitting again.`;
    }
    return {
      message,
      code: error.code,
      fieldErrors,
      retryable,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.status === 400 || error.status === 404 || error.status === 413) {
    return {
      message: error.message,
      code: error.code,
      fieldErrors,
      retryable: false,
      kind: error.kind,
      status: error.status,
    };
  }

  if (error.kind === 'http' && error.status !== undefined && error.status >= 500) {
    return {
      message: error.message,
      code: error.code,
      fieldErrors,
      retryable: true,
      kind: error.kind,
      status: error.status,
    };
  }

  return {
    message: error.message,
    code: error.code,
    fieldErrors,
    retryable: error.retryable,
    retryAfterSeconds: error.retryAfterSeconds,
    kind: error.kind,
    status: error.status,
  };
}
