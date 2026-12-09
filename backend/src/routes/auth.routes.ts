import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { signJWT } from '../lib/jwt.js';
import { auditService } from '../services/audit.service.js';
import { createRateLimiter } from '../lib/rate-limiter.js';
import { requireAuth } from '../lib/auth.js';
import { config } from '../config.js';

const loginSchema = z.object({ email: z.string().email('Email inválido'), password: z.string().min(6) });
const registerSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(12, 'La contraseña debe tener al menos 12 caracteres'),
  name: z.string().min(2, 'El nombre debe tener al menos 2 caracteres'),
});

export async function authRoutes(fastify: FastifyInstance) {
  const loginIpRateLimiter = createRateLimiter({ maxRequests: 10, windowMs: 60_000 });
  const loginAccountRateLimiter = createRateLimiter({
    maxRequests: 5,
    windowMs: 15 * 60_000,
    keyGenerator: (req) => {
      const body = req.body as { email?: unknown } | undefined;
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      return `login-account:${email || req.ip}`;
    },
  });
  const registrationRateLimiter = createRateLimiter({ maxRequests: 5, windowMs: 15 * 60_000 });

  fastify.post('/auth/login', { preHandler: [loginIpRateLimiter, loginAccountRateLimiter] }, async (req, reply) => {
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

  fastify.post('/auth/register', { preHandler: [registrationRateLimiter] }, async (req, reply) => {
    if (!config.allowPublicRegistration) {
      return reply.status(403).send({ code: 'REGISTRATION_DISABLED', message: 'El registro público está deshabilitado.' });
    }
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.toLowerCase();
    if (db.select().from(schema.users).where(eq(schema.users.email, email)).get()) {
      return reply.status(409).send({ code: 'USER_EXISTS', message: 'El usuario ya se encuentra registrado.' });
    }
    const user = { id: crypto.randomUUID(), email, name: parsed.name, role: 'viewer' as const, organizationId: 'org-default' };
    db.insert(schema.users).values({ ...user, passwordHash: await bcrypt.hash(parsed.password, 12), createdAt: new Date().toISOString() }).run();
    const token = signJWT(user);
    await auditService.log({ userId: user.id, userEmail: user.email, action: 'auth.register', resource: 'system:auth', ip: req.ip, status: 'success', details: { role: user.role } });
    return { success: true, token, user };
  });

  fastify.get('/auth/me', { preHandler: requireAuth }, async (req) => {
    return { user: req.authUser };
  });
}
