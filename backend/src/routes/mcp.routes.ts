import { FastifyInstance } from 'fastify';
import { mcpService } from '../services/mcp.service.js';
import { registerMCPServerSchema, toggleMCPActivationSchema } from '../lib/validators.js';
import { requireRole } from '../lib/auth.js';

export async function mcpRoutes(fastify: FastifyInstance) {
  fastify.get('/mcp/servers', async (req) => {
    const servers = await mcpService.getAll();
    if (req.authUser?.role === 'owner' || req.authUser?.role === 'admin') return servers;

    // Developers can inspect server configuration, but never receive environment values.
    return servers.map((server) => ({
      ...server,
      env: server.env
        ? Object.fromEntries(Object.keys(server.env).map((name) => [name, '']))
        : undefined,
    }));
  });

  fastify.post('/mcp/servers', { preHandler: requireRole('owner', 'admin') }, async (req) => {
    const parsed = registerMCPServerSchema.parse(req.body);
    return mcpService.registerServer(parsed as any);
  });

  fastify.post<{ Params: { id: string } }>('/mcp/servers/:id/validate', { preHandler: requireRole('owner', 'admin') }, async (req) => {
    return mcpService.validateServer(req.params.id, req.authUser!.organizationId);
  });

  fastify.post<{ Params: { id: string; toolName: string }; Body: { arguments?: Record<string, unknown> } }>(
    '/mcp/servers/:id/tools/:toolName/call', { preHandler: requireRole('owner', 'admin', 'developer') }, async (req) =>
      mcpService.callTool(req.params.id, req.params.toolName, req.body?.arguments || {})
  );

  fastify.patch<{ Params: { id: string }; Body: { active: boolean } }>(
    '/mcp/servers/:id/activation', { preHandler: requireRole('owner', 'admin') },
    async (req) => {
      const parsed = toggleMCPActivationSchema.parse(req.body);
      return mcpService.toggleActivation(req.params.id, parsed.active, req.authUser!.organizationId);
    }
  );

  fastify.delete<{ Params: { id: string } }>('/mcp/servers/:id', { preHandler: requireRole('owner', 'admin') }, async (req) => {
    return mcpService.delete(req.params.id);
  });
}
