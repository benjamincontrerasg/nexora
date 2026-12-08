import { FastifyInstance } from 'fastify';
import { chatService } from '../services/chat.service.js';
import { sendMessageSchema, respondApprovalSchema } from '../lib/validators.js';
import { verifyJWT } from '../lib/jwt.js';

const requireAuth = async (request: any, reply: any) => {
  const token = request.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token || !verifyJWT(token)) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Se requiere una sesión válida.' });
};

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.get('/chat/conversations', async () => {
    return chatService.getConversations();
  });

  fastify.get<{ Params: { id: string } }>('/chat/conversations/:id', async (req) => {
    return chatService.getById(req.params.id);
  });

  // Server-Sent Events (SSE) stream for real-time conversation updates
  fastify.get<{ Params: { id: string } }>(
    '/chat/conversations/:id/stream',
    async (req, reply) => {
      reply.raw.setHeader('Content-Type', 'text/event-stream');
      reply.raw.setHeader('Cache-Control', 'no-cache');
      reply.raw.setHeader('Connection', 'keep-alive');
      reply.raw.setHeader('Access-Control-Allow-Origin', '*');

      // Send initial heartbeat
      reply.raw.write(`event: connected\ndata: ${JSON.stringify({ conversationId: req.params.id })}\n\n`);

      const interval = setInterval(() => {
        reply.raw.write(': ping\n\n');
      }, 15000);

      req.raw.on('close', () => {
        clearInterval(interval);
      });
    }
  );

  fastify.post<{ Params: { id: string }; Body: { content: string } }>(
    '/chat/conversations/:id/messages',
    { preHandler: requireAuth },
    async (req) => {
      const parsed = sendMessageSchema.parse(req.body);
      return chatService.sendMessage(req.params.id, parsed.content);
    }
  );

  fastify.post<{ Params: { id: string }; Body: { approved: boolean } }>(
    '/chat/approvals/:id/respond',
    { preHandler: requireAuth },
    async (req) => {
      const parsed = respondApprovalSchema.parse(req.body);
      return chatService.respondApproval(req.params.id, parsed.approved);
    }
  );
}
