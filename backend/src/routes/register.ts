import type { FastifyInstance } from 'fastify';
import { requireAuth, requireRole } from '../lib/auth.js';
import { providersRoutes } from './providers.routes.js';
import { agentsRoutes } from './agents.routes.js';
import { mcpRoutes } from './mcp.routes.js';
import { workflowsRoutes } from './workflows.routes.js';
import { chatRoutes } from './chat.routes.js';
import { executionsRoutes } from './executions.routes.js';
import { analyticsRoutes } from './analytics.routes.js';
import { settingsRoutes } from './settings.routes.js';
import { auditRoutes } from './audit.routes.js';
import { notificationsRoutes } from './notifications.routes.js';
import { usersRoutes } from './users.routes.js';

/** All product API routes are private by default; public auth and health routes are registered separately. */
export async function protectedApiRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);
  // Viewers have no access to product data until resource-level policies exist.
  // This prevents cross-account reads of org-default chats, memories, MCP config, etc.
  app.addHook('preHandler', requireRole('owner', 'admin', 'developer'));
  await app.register(providersRoutes);
  await app.register(agentsRoutes);
  await app.register(mcpRoutes);
  await app.register(workflowsRoutes);
  await app.register(chatRoutes);
  await app.register(executionsRoutes);
  await app.register(analyticsRoutes);
  await app.register(settingsRoutes);
  await app.register(auditRoutes);
  await app.register(notificationsRoutes);
  await app.register(usersRoutes);
}
