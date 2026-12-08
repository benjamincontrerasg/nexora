import { FastifyInstance } from 'fastify';
import { mcpService } from '../services/mcp.service.js';
import { registerMCPServerSchema, toggleMCPActivationSchema } from '../lib/validators.js';
import { verifyJWT } from '../lib/jwt.js';

const requireAuth = async (request: any, reply: any) => {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token || !verifyJWT(token)) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Se requiere una sesión válida.' });
};

export async function mcpRoutes(fastify: FastifyInstance) {
  fastify.get('/mcp/servers', { preHandler: requireAuth }, async () => {
    return mcpService.getAll();
  });

  fastify.post('/mcp/servers', { preHandler: requireAuth }, async (req) => {
    const parsed = registerMCPServerSchema.parse(req.body);
    return mcpService.registerServer(parsed as any);
  });

  fastify.post<{ Params: { id: string } }>('/mcp/servers/:id/validate', { preHandler: requireAuth }, async (req) => {
    return mcpService.validateServer(req.params.id);
  });

  fastify.post<{ Params: { id: string; toolName: string }; Body: { arguments?: Record<string, unknown> } }>(
    '/mcp/servers/:id/tools/:toolName/call', { preHandler: requireAuth }, async (req) =>
      mcpService.callTool(req.params.id, req.params.toolName, req.body?.arguments || {})
  );

  fastify.patch<{ Params: { id: string }; Body: { active: boolean } }>(
    '/mcp/servers/:id/activation', { preHandler: requireAuth },
    async (req) => {
      const parsed = toggleMCPActivationSchema.parse(req.body);
      return mcpService.toggleActivation(req.params.id, parsed.active);
    }
  );

  fastify.delete<{ Params: { id: string } }>('/mcp/servers/:id', { preHandler: requireAuth }, async (req) => {
    return mcpService.delete(req.params.id);
  });
}
