import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { config } from './config.js';
import { seedDatabase } from './db/seed.js';
import { AppError } from './lib/errors.js';
import { ZodError } from 'zod';
import { wsManager } from './services/websocket.service.js';

// Route plugins
import { protectedApiRoutes } from './routes/register.js';
import { authRoutes } from './routes/auth.routes.js';

const fastify = Fastify({
  logger: {
    level: 'info',
  },
});

async function main() {
  // Ensure database has seed data
  await seedDatabase();

  // Register CORS
  await fastify.register(cors, {
    origin: true, // Allow frontend dev origins
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Support urlencoded, text and empty/undefined bodies for application/json requests (e.g. DELETE)
  fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body: string | Buffer, done) => {
    try {
      const str = typeof body === 'string' ? body : body?.toString('utf8');
      if (!str || str.trim() === '') {
        return done(null, {});
      }
      const json = JSON.parse(str);
      done(null, json);
    } catch (err: any) {
      done(err, undefined);
    }
  });

  fastify.addContentTypeParser(['application/x-www-form-urlencoded', 'text/plain'], { parseAs: 'string' }, (req, body: string | Buffer, done) => {
    try {
      const str = typeof body === 'string' ? body : body.toString('utf8');
      const json = str ? JSON.parse(str) : {};
      done(null, json);
    } catch {
      done(null, {});
    }
  });

  // Register WebSocket
  await fastify.register(websocket);

  // WebSocket Endpoint for real-time NEXORA events
  fastify.register(async function (app) {
    app.get('/ws', { websocket: true }, (socket, req) => {
      wsManager.registerClient(socket);
    });
  });

  // Global Error Handler
  fastify.setErrorHandler((error: any, request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        code: 'VALIDATION_ERROR',
        message: 'Error de validación en la petición',
        errors: error.flatten().fieldErrors,
      });
    }

    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        code: error.code,
        message: error.message,
      });
    }

    fastify.log.error(error);
    return reply.status(error.statusCode || 500).send({
      code: 'INTERNAL_SERVER_ERROR',
      message: error.message || 'Error interno del servidor',
    });
  });

  // Health check
  fastify.get('/health', async () => {
    return {
      status: 'healthy',
      platform: 'NEXORA Backend API',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
    };
  });

  // Register all routes
  // Register routes under /v1
  await fastify.register(protectedApiRoutes, { prefix: '/v1' });
  // Also register at root level
  await fastify.register(protectedApiRoutes);

  // Auth routes (no prefix — /auth/login, /auth/register, /auth/me)
  await fastify.register(authRoutes);

  try {
    await fastify.listen({ port: config.port, host: config.host });
    console.log(`🚀 NEXORA Backend operativo en http://${config.host}:${config.port}`);
    console.log(`🔌 WebSocket Stream en ws://${config.host}:${config.port}/ws`);
  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
}

main();
