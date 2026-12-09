import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { requireRole } from '../lib/auth.js';
import { auditService } from '../services/audit.service.js';

const updateRoleSchema = z.object({
  role: z.enum(['owner', 'admin', 'developer', 'viewer']),
});

function publicUser(user: typeof schema.users.$inferSelect) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    organizationId: user.organizationId,
    createdAt: user.createdAt,
  };
}

export async function usersRoutes(app: FastifyInstance) {
  app.get('/users', { preHandler: requireRole('owner', 'admin') }, async (request) => {
    const organizationId = request.authUser!.organizationId;
    if (!organizationId) return [];
    const rows = db.select().from(schema.users)
      .where(eq(schema.users.organizationId, organizationId))
      .all();
    return rows.map(publicUser);
  });

  app.patch<{ Params: { id: string }; Body: { role: string } }>(
    '/users/:id/role',
    { preHandler: requireRole('owner', 'admin') },
    async (request, reply) => {
      const parsed = updateRoleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ code: 'INVALID_ROLE', message: 'El rol solicitado no es válido.' });
      }

      const actor = request.authUser!;
      const target = db.select().from(schema.users).where(eq(schema.users.id, request.params.id)).get();
      if (!target || target.organizationId !== actor.organizationId) {
        return reply.status(404).send({ code: 'USER_NOT_FOUND', message: 'Usuario no encontrado.' });
      }

      const nextRole = parsed.data.role;
      if (target.id === actor.id && target.role !== nextRole) {
        return reply.status(400).send({ code: 'SELF_ROLE_CHANGE', message: 'No puedes cambiar tu propio rol.' });
      }

      // Admins can assign viewer/developer, but only an owner can grant or modify admin/owner roles.
      if (actor.role !== 'owner' && (
        target.role === 'owner' || target.role === 'admin' || nextRole === 'owner' || nextRole === 'admin'
      )) {
        return reply.status(403).send({ code: 'ROLE_CHANGE_FORBIDDEN', message: 'Solo un owner puede administrar roles owner/admin.' });
      }

      db.update(schema.users).set({ role: nextRole }).where(eq(schema.users.id, target.id)).run();
      await auditService.log({
        userId: actor.id,
        userEmail: actor.email,
        action: 'user.role_updated',
        resource: `user:${target.id}`,
        ip: request.ip,
        details: { previousRole: target.role, role: nextRole },
      });

      return publicUser({ ...target, role: nextRole });
    },
  );
}
