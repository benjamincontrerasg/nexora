import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import * as schema from '../../db/schema.js';
import { signJWT, type AuthUser } from '../../lib/jwt.js';
import { seedDatabase } from '../../db/seed.js';
import { protectedApiRoutes } from '../register.js';
import { providerService } from '../../services/provider.service.js';
import { agentService } from '../../services/agent.service.js';
import { mcpService } from '../../services/mcp.service.js';
import { notificationsService } from '../../services/notifications.service.js';

describe('API authentication and role authorization', () => {
  let app: FastifyInstance;
  const testUsers: string[] = [];

  beforeEach(async () => {
    await seedDatabase();
    app = Fastify({ logger: false });
    await app.register(protectedApiRoutes, { prefix: '/v1' });
    await app.register(protectedApiRoutes);
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
    for (const id of testUsers.splice(0)) {
      db.delete(schema.users).where(eq(schema.users.id, id)).run();
    }
    vi.restoreAllMocks();
  });

  function tokenFor(role: AuthUser['role'], dbRole: AuthUser['role'] = role) {
    const id = `auth-test-${crypto.randomUUID()}`;
    const email = `${id}@example.test`;
    const name = 'Authorization test';
    testUsers.push(id);
    db.insert(schema.users).values({
      id,
      email,
      name,
      role: dbRole,
      passwordHash: 'test-only',
      organizationId: 'org-default',
      createdAt: new Date().toISOString(),
    }).run();
    return signJWT({ id, email, name, role, organizationId: 'org-default' });
  }

  it('requires an account-backed bearer token on both API prefixes', async () => {
    const root = await app.inject({ method: 'GET', url: '/agents' });
    const versioned = await app.inject({ method: 'GET', url: '/v1/providers' });
    expect(root.statusCode).toBe(401);
    expect(versioned.statusCode).toBe(401);
  });

  it('blocks viewers from product APIs, including provider data and credential changes', async () => {
    const token = tokenFor('viewer');
    const headers = { authorization: `Bearer ${token}` };
    const read = await app.inject({ method: 'GET', url: '/v1/providers', headers });
    const connect = await app.inject({
      method: 'POST', url: '/v1/providers/anthropic/connect', headers,
      payload: { apiKey: 'test-key' },
    });
    expect(read.statusCode).toBe(403);
    expect(connect.statusCode).toBe(403);
  });

  it('uses the database role instead of a stale role claim in the JWT', async () => {
    const token = tokenFor('admin', 'viewer');
    const response = await app.inject({
      method: 'POST', url: '/v1/providers/anthropic/connect',
      headers: { authorization: `Bearer ${token}` },
      payload: { apiKey: 'test-key' },
    });
    expect(response.statusCode).toBe(403);
  });

  it('allows developers to manage agents while reserving provider credentials for admins', async () => {
    const token = tokenFor('developer');
    const agent = vi.spyOn(agentService, 'create').mockResolvedValue({ id: 'agent-test' } as any);
    const connect = vi.spyOn(providerService, 'connect').mockResolvedValue({ success: true, message: 'connected' });
    const headers = { authorization: `Bearer ${token}` };
    const agentResponse = await app.inject({
      method: 'POST', url: '/v1/agents', headers,
      payload: { name: 'Test agent', role: 'Developer', providerId: 'openai', modelId: 'test' },
    });
    const providerResponse = await app.inject({
      method: 'POST', url: '/v1/providers/anthropic/connect', headers,
      payload: { apiKey: 'test-key' },
    });
    expect(agentResponse.statusCode).toBe(200);
    expect(agent).toHaveBeenCalledOnce();
    expect(providerResponse.statusCode).toBe(403);
    expect(connect).not.toHaveBeenCalled();
  });

  it('redacts MCP environment values for developers but preserves them for admins', async () => {
    vi.spyOn(mcpService, 'getAll').mockResolvedValue([{
      id: 'mcp-test', name: 'Test MCP', description: 'test', transport: 'stdio',
      commandOrEndpoint: 'node', args: [], env: { GITHUB_TOKEN: 'secret-token', MODE: 'safe' },
      status: 'connected', isActivated: true, tools: [], logs: [],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }]);
    const developerToken = tokenFor('developer');
    const adminToken = tokenFor('admin');
    const developerResponse = await app.inject({
      method: 'GET', url: '/v1/mcp/servers', headers: { authorization: `Bearer ${developerToken}` },
    });
    const adminResponse = await app.inject({
      method: 'GET', url: '/v1/mcp/servers', headers: { authorization: `Bearer ${adminToken}` },
    });

    expect(developerResponse.json()[0].env).toEqual({ GITHUB_TOKEN: '', MODE: '' });
    expect(developerResponse.body).not.toContain('secret-token');
    expect(adminResponse.json()[0].env).toEqual({ GITHUB_TOKEN: 'secret-token', MODE: 'safe' });
  });

  it('restricts notification webhook URLs to owners and admins', async () => {
    vi.spyOn(notificationsService, 'getChannels').mockReturnValue([{
      id: 'channel-test', name: 'Test', type: 'slack', url: 'https://hooks.example/secret',
      enabled: true, events: ['*'], createdAt: new Date().toISOString(),
    }]);
    const developerToken = tokenFor('developer');
    const adminToken = tokenFor('admin');
    const developerResponse = await app.inject({
      method: 'GET', url: '/v1/notifications/channels', headers: { authorization: `Bearer ${developerToken}` },
    });
    const adminResponse = await app.inject({
      method: 'GET', url: '/v1/notifications/channels', headers: { authorization: `Bearer ${adminToken}` },
    });

    expect(developerResponse.statusCode).toBe(403);
    expect(developerResponse.body).not.toContain('hooks.example');
    expect(adminResponse.statusCode).toBe(200);
    expect(adminResponse.body).toContain('hooks.example/secret');
  });

  it('lets admins assign viewer and developer roles without exposing password hashes', async () => {
    const adminToken = tokenFor('admin');
    const targetId = `role-target-${crypto.randomUUID()}`;
    testUsers.push(targetId);
    db.insert(schema.users).values({
      id: targetId,
      email: `${targetId}@example.test`,
      name: 'Role target',
      role: 'viewer',
      passwordHash: 'must-not-be-returned',
      organizationId: 'org-default',
      createdAt: new Date().toISOString(),
    }).run();
    const headers = { authorization: `Bearer ${adminToken}` };
    const list = await app.inject({ method: 'GET', url: '/v1/users', headers });
    const update = await app.inject({
      method: 'PATCH', url: `/v1/users/${targetId}/role`, headers, payload: { role: 'developer' },
    });
    const forbiddenEscalation = await app.inject({
      method: 'PATCH', url: `/v1/users/${targetId}/role`, headers, payload: { role: 'admin' },
    });

    expect(list.statusCode).toBe(200);
    expect(list.body).not.toContain('must-not-be-returned');
    expect(update.statusCode).toBe(200);
    expect(update.json().role).toBe('developer');
    expect(forbiddenEscalation.statusCode).toBe(403);
  });
});
