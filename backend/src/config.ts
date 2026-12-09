import dotenv from 'dotenv';
import { existsSync } from 'fs';
import { resolve } from 'path';

const envCandidates = [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../.env')];
const envFile = envCandidates.find((candidate) => existsSync(candidate));
dotenv.config(envFile ? { path: envFile } : undefined);

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl: process.env.DATABASE_URL || './data/nexora.db',
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  encryptionKey: process.env.ENCRYPTION_KEY || 'dev-encryption-key-change-in-production-32chars!!',
  jwtSecret: process.env.JWT_SECRET || process.env.ENCRYPTION_KEY || (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-change-this-value' : ''),
  bridgeUrl: process.env.BRIDGE_URL || 'http://127.0.0.1:8765',
  bridgeToken: process.env.BRIDGE_TOKEN || '',
  trustProxy: process.env.TRUST_PROXY === 'true',
  get allowPublicRegistration() { return process.env.ALLOW_PUBLIC_REGISTRATION === 'true'; },
} as const;
