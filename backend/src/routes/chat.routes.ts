import { FastifyInstance } from 'fastify';
import { chatService } from '../services/chat.service.js';
import {
  createConversationSchema,
  updateConversationParticipantsSchema,
  sendMessageSchema,
  respondApprovalSchema,
} from '../lib/validators.js';
import { requireRole } from '../lib/auth.js';

export async function chatRoutes(fastify: FastifyInstance) {
  fastify.post<{ Body: { title: string; participantAgentIds?: string[] } }>(
    '/chat/conversations',
    { preHandler: requireRole('owner', 'admin', 'developer') },
    async (req) => {
      const parsed = createConversationSchema.parse(req.body);
      return chatService.createConversation(parsed.title, parsed.participantAgentIds, req.authUser!.organizationId);
    }
  );

  fastify.patch<{ Params: { id: string }; Body: { participantAgentIds: string[] } }>(
    '/chat/conversations/:id/participants',
    { preHandler: requireRole('owner', 'admin', 'developer') },
    async (req) => {
      const parsed = updateConversationParticipantsSchema.parse(req.body);
      return chatService.updateParticipants(req.params.id, parsed.participantAgentIds);
    }
  );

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
    { preHandler: requireRole('owner', 'admin', 'developer') },
    async (req) => {
      const parsed = sendMessageSchema.parse(req.body);
      return chatService.sendMessage(req.params.id, parsed.content, req.authUser!.organizationId);
    }
  );

  fastify.post<{ Params: { id: string }; Body: { approved: boolean } }>(
    '/chat/approvals/:id/respond',
    { preHandler: requireRole('owner', 'admin') },
    async (req) => {
      const parsed = respondApprovalSchema.parse(req.body);
      return chatService.respondApproval(req.params.id, parsed.approved, req.authUser!.organizationId);
    }
  );
}
