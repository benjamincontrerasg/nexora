import { WebSocket } from 'ws';
import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { WSEvent, WSEventType } from '../types.js';
import type { AuthUser } from '../lib/jwt.js';

interface ClientSession {
  userId: string;
  organizationId: string;
  role: AuthUser['role'];
  expiresAt: number;
}

const sessionRevalidationIntervalMs = 15_000;

class WebSocketManager {
  private clients = new Map<WebSocket, ClientSession>();
  private readonly revalidationTimer = setInterval(() => {
    this.revalidateClientSessions();
  }, sessionRevalidationIntervalMs);

  constructor() {
    this.revalidationTimer.unref();
  }

  public registerClient(ws: WebSocket, userId: string, organizationId: string, role: AuthUser['role'], expiresAt: number) {
    const session: ClientSession = {
      userId,
      organizationId,
      role,
      expiresAt,
    };
    this.clients.set(ws, session);
    console.log(`[WS] Client connected. Total active connections: ${this.clients.size}`);

    ws.on('close', () => {
      this.removeClient(ws);
      console.log(`[WS] Client disconnected. Total active connections: ${this.clients.size}`);
    });

    ws.on('error', (err) => {
      console.error('[WS Error]', err);
      this.removeClient(ws);
    });

    // Send initial welcome/ready event
    this.sendTo(ws, {
      type: 'agent.message',
      payload: {
        id: `sys-${Date.now()}`,
        senderType: 'system',
        senderName: 'NEXORA Gateway',
        content: 'Conexión WebSocket en tiempo real establecida.',
        timestamp: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
    });
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  public removeClient(ws: WebSocket) {
    this.clients.delete(ws);
  }

  public broadcast<T = any>(type: WSEventType, payload: T, organizationId: string) {
    const event: WSEvent<T> = {
      type,
      payload,
      timestamp: new Date().toISOString(),
    };

    const data = JSON.stringify(event);
    for (const [client, session] of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        if (this.isTokenExpired(client, session)) continue;
        if (session.organizationId !== organizationId) continue;
        try {
          client.send(data);
        } catch (err) {
          console.error('[WS Broadcast Error]', err);
        }
      }
    }
  }

  /** Periodic database revalidation; broadcasts intentionally avoid synchronous queries. */
  public revalidateClientSessions() {
    for (const ws of this.clients.keys()) this.revalidateClient(ws);
  }

  private revalidateClient(ws: WebSocket) {
    const session = this.clients.get(ws);
    if (session && this.isTokenExpired(ws, session)) return;
    if (session && !this.isSessionCurrent(session)) {
      this.closeClient(ws, 'Session expired or account changed');
    }
  }

  private isSessionCurrent(session: ClientSession): boolean {
    const currentUser = db.select({
      id: schema.users.id,
      role: schema.users.role,
      organizationId: schema.users.organizationId,
    }).from(schema.users).where(eq(schema.users.id, session.userId)).get();
    if (!currentUser || currentUser.organizationId !== session.organizationId || currentUser.role !== session.role) {
      return false;
    }
    return true;
  }

  private isTokenExpired(ws: WebSocket, session: ClientSession): boolean {
    if (session.expiresAt > Math.floor(Date.now() / 1000)) return false;
    this.closeClient(ws, 'Session expired');
    return true;
  }

  private closeClient(ws: WebSocket, reason: string) {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close(4401, reason);
    }
    this.removeClient(ws);
  }

  private sendTo(ws: WebSocket, event: WSEvent) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(event));
      } catch (err) {
        console.error('[WS Send Error]', err);
      }
    }
  }
}

export const wsManager = new WebSocketManager();
