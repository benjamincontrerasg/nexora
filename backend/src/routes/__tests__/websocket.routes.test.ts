import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import WebSocket from 'ws';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import * as schema from '../../db/schema.js';
import { signJWT } from '../../lib/jwt.js';
import { seedDatabase } from '../../db/seed.js';
import { websocketRoutes } from '../websocket.routes.js';

describe('WebSocket authentication', () => {
  const userId = `ws-auth-${crypto.randomUUID()}`;
  let app: ReturnType<typeof Fastify>;
  let url: string;
  let token: string;

  beforeEach(async () => {
    await seedDatabase();
    const user = {
      id: userId,
      email: `${userId}@example.test`,
      name: 'WebSocket auth test',
      role: 'developer' as const,
      organizationId: 'org-default',
    };
    db.insert(schema.users).values({
      ...user,
      passwordHash: 'test-only',
      createdAt: new Date().toISOString(),
    }).run();
    token = signJWT(user);

    app = Fastify({ logger: false });
    await app.register(websocket);
    await app.register(websocketRoutes);
    await app.listen({ host: '127.0.0.1', port: 0 });
    const address = app.server.address() as AddressInfo;
    url = `ws://127.0.0.1:${address.port}/ws`;
  });

  afterEach(async () => {
    await app.close();
    db.delete(schema.users).where(eq(schema.users.id, userId)).run();
  });

  it('rejects unauthenticated websocket handshakes', async () => {
    const status = await new Promise<number>((resolve, reject) => {
      const socket = new WebSocket(url);
      socket.once('unexpected-response', (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      socket.once('error', reject);
      setTimeout(() => reject(new Error('WebSocket handshake did not finish')), 3000).unref();
    });
    expect(status).toBe(401);
  });

  it('accepts a valid account-backed JWT in the WebSocket subprotocol', async () => {
    const socket = new WebSocket(url, ['nexora', `nexora.bearer.${token}`]);
    await new Promise<void>((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    expect(socket.readyState).toBe(WebSocket.OPEN);
    socket.close();
  });
});
