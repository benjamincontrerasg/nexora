import type { FastifyInstance } from 'fastify';
import { requireWebSocketAuth } from '../lib/auth.js';
import { wsManager } from '../services/websocket.service.js';

export async function websocketRoutes(fastify: FastifyInstance) {
  fastify.get('/ws', { websocket: true, preValidation: requireWebSocketAuth }, (socket) => {
    wsManager.registerClient(socket);
  });
}
