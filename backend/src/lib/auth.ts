import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from 'fastify';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { verifyJWT, type AuthUser } from './jwt.js';

const roles = ['owner', 'admin', 'developer', 'viewer'] as const;
export type UserRole = (typeof roles)[number];

declare module 'fastify' {
  interface FastifyRequest {
    authUser?: AuthUser;
  }
}

function unauthorized(reply: FastifyReply, message = 'Se requiere una sesión válida.') {
  return reply.status(401).send({ code: 'UNAUTHORIZED', message });
}

/** Validates the bearer token and loads the current role from the database. */
async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.authUser) return;

  const authorization = request.headers.authorization;
  const match = authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    unauthorized(reply, 'Cabecera Authorization Bearer requerida.');
    return;
  }

  const payload = verifyJWT(match[1]);
  if (!payload) {
    unauthorized(reply, 'Token JWT inválido o expirado.');
    return;
  }

  const row = db.select().from(schema.users).where(eq(schema.users.id, payload.id)).get();
  if (!row || !roles.includes(row.role as UserRole)) {
    unauthorized(reply, 'La cuenta asociada al token no existe o no tiene un rol válido.');
    return;
  }

  request.authUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as UserRole,
    organizationId: row.organizationId,
  };
}

export const requireAuth: preHandlerHookHandler = async (request, reply) => authenticate(request, reply);

/** Restricts an operation to explicit roles; database role is authoritative. */
export function requireRole(...allowedRoles: UserRole[]): preHandlerHookHandler {
  return async (request, reply) => {
    if (!request.authUser) await authenticate(request, reply);
    if (reply.sent) return;

    if (!request.authUser || !allowedRoles.includes(request.authUser.role)) {
      return reply.status(403).send({
        code: 'FORBIDDEN',
        message: 'Tu rol no tiene permiso para realizar esta operación.',
      });
    }
  };
}
