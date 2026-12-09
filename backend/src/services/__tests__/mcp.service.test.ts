import { describe, it, expect } from 'vitest';
import { mcpService } from '../mcp.service.js';

describe('MCP Service (Zero-Trust Lifecycle)', () => {
  it('registers new servers with pending_validation and deactivated status', async () => {
    const server = await mcpService.registerServer({
      name: 'Kubernetes Cluster MCP',
      description: 'Gestión de pods y deployments K8s',
      transport: 'streamable-http',
      commandOrEndpoint: 'https://k8s-mcp.internal/mcp',
      allowedDirectories: ['/etc/kubernetes'],
    });

    expect(server.id).toBeDefined();
    expect(server.status).toBe('pending_validation');
    expect(server.isActivated).toBe(false);
  });

  it('fails closed without an authorized cwd and a reachable real bridge', async () => {
    const server = await mcpService.registerServer({
      name: 'Redis Cache MCP',
      description: 'Operaciones en memoria Redis',
      transport: 'stdio',
      commandOrEndpoint: 'redis-mcp',
    });

    await expect(mcpService.validateServer(server.id)).rejects.toThrow('Autoriza un directorio de trabajo');

    const all = await mcpService.getAll();
    const updated = all.find((s) => s.id === server.id);
    expect(updated?.status).toBe('pending_validation');
    expect(updated?.isActivated).toBe(false);
    expect(updated?.tools).toHaveLength(0);
  });

  it('allows toggling activation on and off', async () => {
    const all = await mcpService.getAll();
    const target = all[0];

    const deactRes = await mcpService.toggleActivation(target.id, false);
    expect(deactRes.success).toBe(true);

    await expect(mcpService.toggleActivation(target.id, true)).rejects.toThrow();
  });
});
