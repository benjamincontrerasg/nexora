import { FastifyInstance } from 'fastify';
import { providerService } from '../services/provider.service.js';
import { connectProviderSchema, testProviderSchema, updateProviderSchema } from '../lib/validators.js';
import { requireRole } from '../lib/auth.js';

export async function providersRoutes(fastify: FastifyInstance) {
  fastify.get('/providers', async () => {
    return providerService.getAll();
  });

  fastify.get<{ Params: { id: string } }>('/providers/:id', async (req) => {
    return providerService.getById(req.params.id);
  });

  fastify.post<{ Params: { id: string }; Body: { apiKey?: string; defaultModelId?: string; apiEndpoint?: string } }>(
    '/providers/:id/connect',
    { preHandler: requireRole('owner', 'admin') },
    async (req) => {
      const parsed = connectProviderSchema.parse(req.body);
      return providerService.connect(req.params.id, parsed.apiKey, parsed.defaultModelId, parsed.apiEndpoint);
    }
  );

  fastify.delete<{ Params: { id: string } }>('/providers/:id/credentials', { preHandler: requireRole('owner', 'admin') }, async (req) => {
    return providerService.disconnect(req.params.id);
  });

  fastify.patch<{ Params: { id: string }; Body: { defaultModelId: string } }>(
    '/providers/:id',
    { preHandler: requireRole('owner', 'admin') },
    async (req) => {
      const parsed = updateProviderSchema.parse(req.body);
      return providerService.updateDefaultModel(req.params.id, parsed.defaultModelId);
    }
  );

  fastify.post<{ Params: { id: string }; Body: { apiEndpoint?: string } }>('/providers/:id/test', { preHandler: requireRole('owner', 'admin') }, async (req) => {
    const parsed = testProviderSchema.parse(req.body);
    return providerService.testConnection(req.params.id, parsed?.apiEndpoint);
  });
}
