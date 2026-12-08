import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import path from 'node:path';
import { createBridgeServer } from '../server.js';

describe('MCP bridge integration over real STDIO process', () => {
  const cwd = process.cwd();
  const fixture = path.join(cwd, 'src/__tests__/fixtures/echo-mcp-server.mjs');
  const thirdPartyServer = path.join(cwd, 'node_modules/@modelcontextprotocol/server-everything/dist/index.js');
  const fixtureDefinition = { id: 'echo-fixture', name: 'Echo fixture', command: process.execPath, args: [fixture], cwd, env: {} };
  const thirdPartyDefinition = {
    id: 'mcp-server-everything-1.0.0',
    name: 'Official MCP Server Everything 1.0.0',
    command: process.execPath,
    args: [thirdPartyServer, 'stdio'],
    cwd,
    env: {},
  };
  const config = {
    port: 8797,
    host: '127.0.0.1',
    authorizedDirectories: [cwd],
    authorizedMcpServers: [fixtureDefinition, thirdPartyDefinition],
    backendUrl: 'http://127.0.0.1:3001',
    allowStdioExecution: true,
  };
  const { fastify, processManager } = createBridgeServer(config);

  beforeAll(async () => fastify.ready());
  afterAll(async () => { processManager.stopAll(); await fastify.close(); });

  it('spawns, initializes, lists tools and executes tools/call through JSON-RPC', async () => {
    const spawn = await fastify.inject({ method: 'POST', url: '/mcp/spawn', payload: { id: 'echo-fixture', name: 'Echo fixture', command: process.execPath, args: [fixture], cwd, env: {} } });
    expect(spawn.statusCode).toBe(200);

    const initialize = await fastify.inject({ method: 'POST', url: '/mcp/call', payload: { processId: 'echo-fixture', request: { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1' } } } } });
    expect(JSON.parse(initialize.body).result.serverInfo.name).toBe('echo-fixture');
    await fastify.inject({ method: 'POST', url: '/mcp/notify', payload: { processId: 'echo-fixture', notification: { jsonrpc: '2.0', method: 'notifications/initialized' } } });

    const listed = await fastify.inject({ method: 'POST', url: '/mcp/call', payload: { processId: 'echo-fixture', request: { jsonrpc: '2.0', id: 2, method: 'tools/list' } } });
    expect(JSON.parse(listed.body).result.tools[0].name).toBe('echo');
    const called = await fastify.inject({ method: 'POST', url: '/mcp/call', payload: { processId: 'echo-fixture', request: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'echo', arguments: { message: 'MCP real' } } } } });
    expect(JSON.parse(called.body).result.content[0].text).toBe('MCP real');
  });

  it('interoperates with the pinned third-party MCP Server Everything package over STDIO', async () => {
    const spawn = await fastify.inject({
      method: 'POST', url: '/mcp/spawn',
      payload: thirdPartyDefinition,
    });
    expect(spawn.statusCode).toBe(200);

    const initialize = await fastify.inject({
      method: 'POST', url: '/mcp/call',
      payload: { processId: thirdPartyDefinition.id, request: {
        jsonrpc: '2.0', id: 'third-party-init', method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'NEXORA test', version: '1' } },
      } },
    });
    expect(JSON.parse(initialize.body).result.protocolVersion).toBeDefined();
    await fastify.inject({
      method: 'POST', url: '/mcp/notify',
      payload: { processId: thirdPartyDefinition.id, notification: { jsonrpc: '2.0', method: 'notifications/initialized' } },
    });

    const listed = await fastify.inject({
      method: 'POST', url: '/mcp/call',
      payload: { processId: thirdPartyDefinition.id, request: { jsonrpc: '2.0', id: 'third-party-tools', method: 'tools/list' } },
    });
    const tools = JSON.parse(listed.body).result.tools as Array<{ name: string }>;
    expect(tools.some((tool) => tool.name === 'echo')).toBe(true);

    const called = await fastify.inject({
      method: 'POST', url: '/mcp/call',
      payload: { processId: thirdPartyDefinition.id, request: {
        jsonrpc: '2.0', id: 'third-party-echo', method: 'tools/call',
        params: { name: 'echo', arguments: { message: 'third-party MCP works' } },
      } },
    });
    expect(JSON.parse(called.body).result.content[0].text).toBe('Echo: third-party MCP works');
  });
});
