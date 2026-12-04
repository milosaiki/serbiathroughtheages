import { NotFoundException } from '@nestjs/common';
import { ConflictError, ValidationError } from '../errors/domain-errors.js';
import { ApiExceptionFilter } from './api-exception.filter.js';
import { toFieldIssues } from './schema-validation.js';

describe('ApiExceptionFilter.toApiError', () => {
  const filter = new ApiExceptionFilter();

  it('maps domain errors with their extras', () => {
    expect(
      filter.toApiError(
        new ValidationError('Validation failed', [
          { path: 'a.0', message: 'bad' },
        ]),
      ),
    ).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Validation failed',
      issues: [{ path: 'a.0', message: 'bad' }],
    });
    expect(
      filter.toApiError(new ConflictError('taken', ['battles:kosovo'])),
    ).toMatchObject({
      statusCode: 409,
      references: ['battles:kosovo'],
    });
  });

  it('maps Prisma unique violations to 409', () => {
    const error = Object.assign(
      new Error('Unique constraint failed on the fields: (`sort`)'),
      {
        name: 'PrismaClientKnownRequestError',
        code: 'P2002',
      },
    );
    expect(filter.toApiError(error)).toMatchObject({
      statusCode: 409,
      error: 'Conflict',
    });
  });

  it('emits the machine-readable code of a ConflictError', () => {
    expect(
      filter.toApiError(new ConflictError('busy', undefined, 'sync_running')),
    ).toEqual({
      statusCode: 409,
      error: 'Conflict',
      message: 'busy',
      code: 'sync_running',
    });
    expect(filter.toApiError(new ConflictError('x'))).not.toHaveProperty(
      'code',
    );
  });

  it('emits the machine-readable code of a ValidationError', () => {
    expect(
      filter.toApiError(
        new ValidationError(
          'Too many',
          [{ path: 'url', message: 'max' }],
          'source_limit',
        ),
      ),
    ).toEqual({
      statusCode: 400,
      error: 'Bad Request',
      message: 'Too many',
      issues: [{ path: 'url', message: 'max' }],
      code: 'source_limit',
    });
  });

  it('labels a primary-key unique violation id_taken, but not other unique columns', () => {
    const p2002 = (meta: unknown) =>
      Object.assign(new Error('Unique constraint failed'), {
        name: 'PrismaClientKnownRequestError',
        code: 'P2002',
        meta,
      });
    expect(filter.toApiError(p2002({ target: ['id'] }))).toMatchObject({
      statusCode: 409,
      code: 'id_taken',
    });
    expect(filter.toApiError(p2002(undefined))).toMatchObject({
      code: 'id_taken',
    });
    expect(
      filter.toApiError(
        p2002({
          driverAdapterError: { cause: { constraint: { fields: ['sort'] } } },
        }),
      ),
    ).not.toHaveProperty('code');
  });

  it('keeps Nest HTTP exceptions and hides internals on unknown errors', () => {
    expect(
      filter.toApiError(new NotFoundException('Cannot GET /v1/x')),
    ).toMatchObject({ statusCode: 404 });
    expect(
      filter.toApiError(new Error('connection string postgres://secret')),
    ).toEqual({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal error',
    });
  });
});

describe('toFieldIssues', () => {
  it('joins paths with dots and splits unknown keys per field', () => {
    // zod's unrecognized_keys issue carries extra fields beyond the Standard Schema issue shape.
    const unknownKeys = {
      message: 'Unrecognized keys',
      path: ['neighbors', 0],
      code: 'unrecognized_keys',
      keys: ['x', 'y'],
    };
    expect(
      toFieldIssues([
        { message: 'Required', path: ['events', 2, { key: 'text' }] },
        unknownKeys,
      ]),
    ).toEqual([
      { path: 'events.2.text', message: 'Required' },
      { path: 'neighbors.0.x', message: 'Unknown field' },
      { path: 'neighbors.0.y', message: 'Unknown field' },
    ]);
  });
});
