import type { FastifyInstance } from 'fastify';
import { requireWebSocketAuth } from '../lib/auth.js';
import { wsManager } from '../services/websocket.service.js';

export async function websocketRoutes(fastify: FastifyInstance) {
  fastify.get('/ws', { websocket: true, preValidation: requireWebSocketAuth }, (socket, request) => {
    const user = request.authUser;
    const expiresAt = request.authTokenExpiresAt;
    if (!user || !user.organizationId || !expiresAt) {
      socket.close(4401, 'Authentication required');
      return;
    }
    wsManager.registerClient(socket, user.id, user.organizationId, user.role, expiresAt);
  });
}
