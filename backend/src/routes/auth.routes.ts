import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { signJWT, verifyJWT } from '../lib/jwt.js';
import { auditService } from '../services/audit.service.js';
import { createRateLimiter } from '../lib/rate-limiter.js';

const authRateLimiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });
const loginSchema = z.object({ email: z.string().email('Email inválido'), password: z.string().min(6) });
const registerSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(12, 'La contraseña debe tener al menos 12 caracteres'),
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
});

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post('/auth/login', { preHandler: [authRateLimiter] }, async (req, reply) => {
    const parsed = loginSchema.parse(req.body);
    const userRow = db.select().from(schema.users).where(eq(schema.users.email, parsed.email.toLowerCase())).get();
    if (!userRow || !(await bcrypt.compare(parsed.password, userRow.passwordHash))) {
      await auditService.log({ userEmail: parsed.email, action: 'auth.login', resource: 'system:auth', ip: req.ip, status: 'failure', details: { reason: 'Credenciales inválidas' } });
      return reply.status(401).send({ code: 'INVALID_CREDENTIALS', message: 'Credenciales inválidas.' });
    }
    const user = { id: userRow.id, email: userRow.email, name: userRow.name, role: userRow.role as 'owner' | 'admin' | 'developer' | 'viewer', organizationId: userRow.organizationId };
    const token = signJWT(user);
    await auditService.log({ userId: user.id, userEmail: user.email, action: 'auth.login', resource: 'system:auth', ip: req.ip, status: 'success', details: { role: user.role } });
    return { success: true, token, user };
  });

  fastify.post('/auth/register', { preHandler: [authRateLimiter] }, async (req, reply) => {
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.toLowerCase();
    if (db.select().from(schema.users).where(eq(schema.users.email, email)).get()) {
      return reply.status(409).send({ code: 'USER_EXISTS', message: 'El usuario ya se encuentra registrado.' });
    }
    const user = { id: crypto.randomUUID(), email, name: parsed.name, role: 'developer' as const, organizationId: 'org-default' };
    db.insert(schema.users).values({ ...user, passwordHash: await bcrypt.hash(parsed.password, 12), createdAt: new Date().toISOString() }).run();
    const token = signJWT(user);
    await auditService.log({ userId: user.id, userEmail: user.email, action: 'auth.register', resource: 'system:auth', ip: req.ip, status: 'success', details: { role: user.role } });
    return { success: true, token, user };
  });

  fastify.get('/auth/me', async (req, reply) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) return reply.status(401).send({ code: 'UNAUTHORIZED', message: 'Cabecera Authorization Bearer requerida.' });
    const payload = verifyJWT(authHeader.substring(7));
    if (!payload) return reply.status(401).send({ code: 'INVALID_TOKEN', message: 'Token JWT inválido o expirado.' });
    const row = db.select().from(schema.users).where(eq(schema.users.id, payload.id)).get();
    if (!row) return reply.status(401).send({ code: 'INVALID_TOKEN', message: 'La cuenta asociada al token ya no existe.' });
    return { user: { id: row.id, email: row.email, name: row.name, role: row.role, organizationId: row.organizationId } };
  });
}
