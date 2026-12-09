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
    authTokenExpiresAt?: number;
  }
}

function unauthorized(reply: FastifyReply, message = 'Se requiere una sesión válida.') {
  return reply.status(401).send({ code: 'UNAUTHORIZED', message });
}

/** Validates a JWT and loads the current role from the database. */
export async function authenticateToken(token: string): Promise<AuthUser | null> {
  const payload = verifyJWT(token);
  if (!payload) return null;
  const row = db.select().from(schema.users).where(eq(schema.users.id, payload.id)).get();
  if (!row || !roles.includes(row.role as UserRole)) return null;

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role as UserRole,
    organizationId: row.organizationId,
  };
}

/** Validates an HTTP bearer token and loads the current role from the database. */
async function authenticate(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (request.authUser) return;
  const match = request.headers.authorization?.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    unauthorized(reply, 'Cabecera Authorization Bearer requerida.');
    return;
  }

  const user = await authenticateToken(match[1]);
  if (!user) {
    unauthorized(reply, 'Token inválido o la cuenta asociada no existe o no tiene un rol válido.');
    return;
  }
  request.authUser = user;
}

/** Browser WebSocket APIs cannot set Authorization; accept a JWT in a dedicated subprotocol. */
export const requireWebSocketAuth: preHandlerHookHandler = async (request, reply) => {
  const header = request.headers['sec-websocket-protocol'];
  const protocols = (Array.isArray(header) ? header.join(',') : header || '').split(',').map((value) => value.trim());
  const tokenProtocol = protocols.find((value) => value.startsWith('nexora.bearer.'));
  if (!tokenProtocol) {
    unauthorized(reply, 'Se requiere autenticación para el WebSocket.');
    return;
  }

  const token = tokenProtocol.slice('nexora.bearer.'.length);
  const payload = verifyJWT(token);
  const user = await authenticateToken(token);
  if (!user) {
    unauthorized(reply, 'Token WebSocket inválido o expirado.');
    return;
  }
  if (user.role === 'viewer') {
    return reply.status(403).send({
      code: 'FORBIDDEN',
      message: 'Tu rol no tiene permiso para recibir eventos en tiempo real.',
    });
  }
  request.authUser = user;
  request.authTokenExpiresAt = payload?.exp;
};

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
