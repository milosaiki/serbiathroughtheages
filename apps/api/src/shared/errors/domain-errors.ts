// Framework-free error vocabulary shared by every feature's domain and application layers.
// The global ApiExceptionFilter (shared/http) is the only place these become HTTP statuses.
import type { ApiErrorCode, FieldIssue } from '@srb/contracts';

export abstract class DomainError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** 404: the entity does not exist. */
export class NotFoundError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

/**
 * 409: duplicate id, a delete blocked by references (`references` lists `table:id`), or a state
 * conflict. `code` is the machine-readable reason clients branch on (API_ERROR_CODES).
 */
export class ConflictError extends DomainError {
  constructor(
    message: string,
    readonly references?: readonly string[],
    readonly code?: ApiErrorCode,
  ) {
    super(message);
  }
}

/**
 * 400 with field-level issues: schema failures and unknown references. `code` is set where clients
 * must branch on the reason (API_ERROR_CODES), e.g. `source_limit`.
 */
export class ValidationError extends DomainError {
  constructor(
    message: string,
    readonly issues: readonly FieldIssue[],
    readonly code?: ApiErrorCode,
  ) {
    super(message);
  }
}

/** 401: bad credentials, or an identity that no longer exists. */
export class UnauthenticatedError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

/** 503: a dependency (the database) is unreachable. */
export class ServiceUnavailableError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}
