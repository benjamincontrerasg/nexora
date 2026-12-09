import Fastify from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { config } from '../../config.js';
import { db } from '../../db/connection.js';
import * as schema from '../../db/schema.js';
import { authRoutes } from '../auth.routes.js';

describe('public authentication endpoints', () => {
  let app: ReturnType<typeof Fastify>;
  const createdUserIds: string[] = [];

  beforeEach(async () => {
    app = Fastify({ logger: false });
    await app.register(authRoutes);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    for (const id of createdUserIds.splice(0)) {
      db.delete(schema.users).where(eq(schema.users.id, id)).run();
    }
    vi.unstubAllEnvs();
  });

  it('disables public registration by default', async () => {
    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'false');
    const response = await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'closed@example.test', name: 'Closed Signup', password: 'long-password-123' },
    });
    expect(response.statusCode).toBe(403);
    expect(response.json().code).toBe('REGISTRATION_DISABLED');
  });

  it('creates only viewer accounts when public registration is enabled', async () => {
    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'true');
    const response = await app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'viewer@example.test', name: 'Public Viewer', password: 'long-password-123' },
    });
    expect(response.statusCode).toBe(200);
    const result = response.json();
    expect(result.user.role).toBe('viewer');
    createdUserIds.push(result.user.id);
  });

  it('uses independent register and per-account login limits', async () => {
    vi.stubEnv('ALLOW_PUBLIC_REGISTRATION', 'false');
    const registration = () => app.inject({
      method: 'POST', url: '/auth/register',
      payload: { email: 'closed@example.test', name: 'Closed Signup', password: 'long-password-123' },
    });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await registration()).statusCode).toBe(403);
    }
    expect((await registration()).statusCode).toBe(429);

    const login = () => app.inject({
      method: 'POST', url: '/auth/login',
      payload: { email: 'throttle-user@example.test', password: 'incorrect-password' },
    });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await login()).statusCode).toBe(401);
    }
    expect((await login()).statusCode).toBe(429);
  });
});
