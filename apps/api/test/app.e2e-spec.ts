// End-to-end through the real Nest app (guards, pipes, filter, prefix, helmet), with in-memory
// adapters bound in place of Postgres. No database or network is touched (see support/e2e-app.ts).
import type { INestApplication } from '@nestjs/common';
import type { ApiError, AuthSession, City, Era } from '@srb/contracts';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { ADMIN, createApp, login } from './support/e2e-app.js';
import type { RepositoryAtlasReader } from './support/fakes.js';
import { sampleAtlas } from './support/fixtures.js';

describe('api (e2e)', () => {
  let app: INestApplication<App>;
  let reader: RepositoryAtlasReader;
  let token: string;

  beforeAll(async () => {
    ({ app, reader } = await createApp());
    const response = await login(app).expect(200);
    const session = response.body as AuthSession;
    expect(session.admin).toEqual({ id: ADMIN.id, email: ADMIN.email });
    expect(Date.parse(session.expiresAt)).toBeGreaterThan(Date.now());
    token = session.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  const server = () => request(app.getHttpServer());
  const auth = () => ({ Authorization: `Bearer ${token}` });

  it('GET /v1/health', async () => {
    await server().get('/v1/health').expect(200, { status: 'ok' });
  });

  describe('auth', () => {
    it('401 without a token on admin routes and /auth/me', async () => {
      const response = await server().get('/v1/admin/eras').expect(401);
      expect(response.body).toEqual({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Missing bearer token',
      });
      await server().get('/v1/auth/me').expect(401);
    });

    it('401 with a tampered token', async () => {
      await server()
        .get('/v1/admin/eras')
        .set('Authorization', `Bearer ${token}x`)
        .expect(401);
    });

    it('401 with the same message for a wrong password', async () => {
      const response = await login(app, 'wrong-password').expect(401);
      expect((response.body as ApiError).message).toBe(
        'Invalid email or password',
      );
    });

    it('GET /v1/auth/me returns the identity', async () => {
      await server()
        .get('/v1/auth/me')
        .set(auth())
        .expect(200, { id: ADMIN.id, email: ADMIN.email });
    });
  });

  describe('validation', () => {
    it('400 with issues[] for a body that fails the shared schema', async () => {
      const response = await server()
        .post('/v1/admin/cities')
        .set(auth())
        .send({ id: 'Bad Slug', name: '', lon: 500, lat: 10, extra: true })
        .expect(400);
      const body = response.body as ApiError;
      expect(body).toMatchObject({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
      });
      expect(body.issues?.map((issue) => issue.path).sort()).toEqual([
        'extra',
        'id',
        'lon',
        'name',
      ]);
    });

    it('400 for a malformed reign id', async () => {
      const response = await server()
        .get('/v1/admin/reigns/not-a-uuid')
        .set(auth())
        .expect(400);
      expect((response.body as ApiError).issues).toEqual([
        { path: 'id', message: 'Must be a UUID' },
      ]);
    });

    it('400 with issues[] for unknown references', async () => {
      const { id: _id, ...era } = sampleAtlas().eras[0];
      const response = await server()
        .put('/v1/admin/eras/raska')
        .set(auth())
        .send({ ...era, capital: 'atlantis' })
        .expect(400);
      expect((response.body as ApiError).issues).toEqual([
        { path: 'capital', message: 'Unknown city "atlantis"' },
      ]);
    });
  });

  describe('admin CRUD', () => {
    it('create -> get -> 409 delete guard -> unblock -> delete', async () => {
      const city: City = {
        id: 'kraljevo',
        name: 'Kraljevo',
        lon: 20.69,
        lat: 43.72,
      };
      await server()
        .post('/v1/admin/cities')
        .set(auth())
        .send(city)
        .expect(201, city);
      await server()
        .get('/v1/admin/cities/kraljevo')
        .set(auth())
        .expect(200, city);
      await server()
        .post('/v1/admin/cities')
        .set(auth())
        .send(city)
        .expect(409)
        .expect((response) => {
          expect((response.body as ApiError).code).toBe('id_taken');
        });

      const era: Era = {
        ...sampleAtlas().eras[0],
        id: 'zica',
        sort: 9,
        capital: 'kraljevo',
      };
      await server().post('/v1/admin/eras').set(auth()).send(era).expect(201);

      const blocked = await server()
        .delete('/v1/admin/cities/kraljevo')
        .set(auth())
        .expect(409);
      expect(blocked.body).toMatchObject({
        statusCode: 409,
        error: 'Conflict',
        references: ['eras:zica'],
      });

      await server().delete('/v1/admin/eras/zica').set(auth()).expect(204);
      await server()
        .delete('/v1/admin/cities/kraljevo')
        .set(auth())
        .expect(204);
      await server().get('/v1/admin/cities/kraljevo').set(auth()).expect(404);
    });

    it('lists in atlas order', async () => {
      const response = await server()
        .get('/v1/admin/cities')
        .set(auth())
        .expect(200);
      expect((response.body as City[]).map((city) => city.id)).toEqual([
        'belgrade',
        'ras',
      ]);
    });
  });

  describe('GET /v1/atlas', () => {
    it('serves cache headers and a strong ETag, 304 on If-None-Match, new ETag after a write', async () => {
      const first = await server().get('/v1/atlas').expect(200);
      const etag = first.headers['etag'];
      expect(etag).toMatch(/^"[A-Za-z0-9_-]+"$/);
      expect(first.headers['cache-control']).toBe(
        'public, max-age=60, stale-while-revalidate=300',
      );
      expect(Object.keys(first.body as object)).toEqual([
        'eras',
        'people',
        'battles',
        'reigns',
        'dynasties',
        'cities',
        'places',
        'images',
      ]);

      const readsBefore = reader.reads;
      const notModified = await server()
        .get('/v1/atlas')
        .set('If-None-Match', etag)
        .expect(304);
      expect(notModified.text).toBe('');
      expect(reader.reads).toBe(readsBefore); // served from cache

      await server()
        .put('/v1/admin/cities/belgrade')
        .set(auth())
        .send({ name: 'Beograd', lon: 20.46, lat: 44.82 })
        .expect(200);
      const after = await server()
        .get('/v1/atlas')
        .set('If-None-Match', etag)
        .expect(200);
      expect(after.headers['etag']).not.toBe(etag);
      expect(reader.reads).toBe(readsBefore + 1);
    });
  });
});

describe('login rate limit (e2e)', () => {
  it('returns 429 after 5 attempts per minute', async () => {
    const { app } = await createApp();
    try {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        await login(app, 'wrong-password').expect(401);
      }
      const response = await login(app).expect(429);
      expect((response.body as ApiError).statusCode).toBe(429);
    } finally {
      await app.close();
    }
  });
});
