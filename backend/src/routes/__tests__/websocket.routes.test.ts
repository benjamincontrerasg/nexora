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
import { wsManager } from '../../services/websocket.service.js';

function connect(socketUrl: string, jwt: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(socketUrl, ['nexora', `nexora.bearer.${jwt}`]);
    socket.once('open', () => resolve(socket));
    socket.once('error', reject);
  });
}

function waitForClose(socket: WebSocket): Promise<number> {
  return new Promise((resolve, reject) => {
    socket.once('close', (code) => resolve(code));
    setTimeout(() => reject(new Error('WebSocket did not close')), 3000).unref();
  });
}

describe('WebSocket authentication', () => {
  const userId = `ws-auth-${crypto.randomUUID()}`;
  let app: ReturnType<typeof Fastify>;
  let url: string;
  let token: string;
  const createdUserIds: string[] = [];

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
    createdUserIds.push(userId);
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
    for (const id of createdUserIds.splice(0)) {
      db.delete(schema.users).where(eq(schema.users.id, id)).run();
    }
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
    const socket = await connect(url, token);
    expect(socket.readyState).toBe(WebSocket.OPEN);
    socket.close();
  });

  it('rejects viewers from organization-wide event streams', async () => {
    const viewerId = `ws-viewer-${crypto.randomUUID()}`;
    db.insert(schema.users).values({
      id: viewerId,
      email: `${viewerId}@example.test`,
      name: 'WebSocket viewer test',
      role: 'viewer',
      organizationId: 'org-default',
      passwordHash: 'test-only',
      createdAt: new Date().toISOString(),
    }).run();
    createdUserIds.push(viewerId);

    const status = await new Promise<number>((resolve, reject) => {
      const socket = new WebSocket(url, ['nexora', `nexora.bearer.${signJWT({
        id: viewerId,
        email: `${viewerId}@example.test`,
        name: 'WebSocket viewer test',
        role: 'viewer',
        organizationId: 'org-default',
      })}`]);
      socket.once('unexpected-response', (_request, response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      socket.once('error', reject);
      setTimeout(() => reject(new Error('Viewer WebSocket handshake did not finish')), 3000).unref();
    });
    expect(status).toBe(403);
  });

  it('closes a live socket after the account is deleted', async () => {
    const socket = await connect(url, token);
    const closed = waitForClose(socket);
    db.delete(schema.users).where(eq(schema.users.id, userId)).run();

    wsManager.broadcast('workflow.progress', { status: 'test' }, 'org-default');
    expect(socket.readyState).toBe(WebSocket.OPEN);
    wsManager.revalidateClientSessions();
    expect(await closed).toBe(4401);
  });

  it('closes a live socket after the account role changes', async () => {
    const socket = await connect(url, token);
    const closed = waitForClose(socket);
    db.update(schema.users).set({ role: 'viewer' }).where(eq(schema.users.id, userId)).run();

    wsManager.revalidateClientSessions();
    expect(await closed).toBe(4401);
  });

  it('delivers events only to clients in the target organization', async () => {
    const other = {
      id: `ws-other-${crypto.randomUUID()}`,
      email: `ws-other-${crypto.randomUUID()}@example.test`,
      name: 'Other organization',
      role: 'developer' as const,
      organizationId: 'org-other',
    };
    db.insert(schema.users).values({
      ...other,
      passwordHash: 'test-only',
      createdAt: new Date().toISOString(),
    }).run();
    createdUserIds.push(other.id);

    const defaultSocket = await connect(url, token);
    const otherSocket = await connect(url, signJWT(other));
    let otherReceivedEvent = false;
    otherSocket.on('message', (raw) => {
      if (JSON.parse(raw.toString()).type === 'workflow.progress') otherReceivedEvent = true;
    });
    const expectedEvent = new Promise<void>((resolve, reject) => {
      defaultSocket.on('message', (raw) => {
        if (JSON.parse(raw.toString()).type === 'workflow.progress') resolve();
      });
      setTimeout(() => reject(new Error('Target organization did not receive event')), 3000).unref();
    });

    wsManager.broadcast('workflow.progress', { status: 'scoped' }, 'org-default');
    await expectedEvent;
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(otherReceivedEvent).toBe(false);
    defaultSocket.close();
    otherSocket.close();
  });

  it('closes a live socket as soon as an expired token is checked', async () => {
    const shortToken = signJWT({
      id: userId,
      email: `${userId}@example.test`,
      name: 'WebSocket auth test',
      role: 'developer',
      organizationId: 'org-default',
    }, 1);
    const socket = await connect(url, shortToken);
    const closed = waitForClose(socket);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    wsManager.broadcast('workflow.progress', { status: 'after-expiration' }, 'org-default');
    expect(await closed).toBe(4401);
  });
});
