import { db } from '../db/connection.js';
import * as schema from '../db/schema.js';
import { eq } from 'drizzle-orm';
import { MCPServer, MCPTool, MCPLog, MCPTransport } from '../types.js';
import { NotFoundError } from '../lib/errors.js';
import { wsManager } from './websocket.service.js';
import { config } from '../config.js';

async function bridgeRequest<T>(endpoint: string, payload?: unknown): Promise<T> {
  const response = await fetch(`${config.bridgeUrl}${endpoint}`, {
    method: payload === undefined ? 'GET' : 'POST',
    headers: {
      ...(payload === undefined ? {} : { 'content-type': 'application/json' }),
      ...(config.bridgeToken ? { authorization: `Bearer ${config.bridgeToken}` } : {}),
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    signal: AbortSignal.timeout(12_000),
  });
  const data = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `Bridge HTTP ${response.status}`);
  return data;
}

export const mcpService = {
  async getAll(): Promise<MCPServer[]> {
    const servers = db.select().from(schema.mcpServers).all();
    const tools = db.select().from(schema.mcpTools).all();
    const toolAssignments = db.select().from(schema.mcpToolAssignments).all();
    const logs = db.select().from(schema.mcpLogs).all();

    return servers.map((s) => {
      const serverTools: MCPTool[] = tools
        .filter((t) => t.serverId === s.id)
        .map((t) => {
          const assignedAgentIds = toolAssignments
            .filter((a) => a.toolId === t.id)
            .map((a) => a.agentId);

          let inputSchema = { type: 'object', properties: {} };
          try {
            inputSchema = JSON.parse(t.inputSchema);
          } catch {
            // fallback
          }

          return {
            id: t.id,
            serverId: t.serverId,
            serverName: s.name,
            name: t.name,
            description: t.description,
            inputSchema,
            isWriteOperation: t.isWriteOperation,
            requiresApproval: t.requiresApproval,
            assignedAgentIds,
          };
        });

      const serverLogs: MCPLog[] = logs
        .filter((l) => l.serverId === s.id)
        .map((l) => ({
          id: l.id,
          timestamp: l.timestamp,
          level: l.level as any,
          message: l.message,
        }))
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

      let args: string[] | undefined;
      let env: Record<string, string> | undefined;
      let allowedDirectories: string[] | undefined;

      try {
        if (s.args) args = JSON.parse(s.args);
        if (s.env) env = JSON.parse(s.env);
        if (s.allowedDirectories) allowedDirectories = JSON.parse(s.allowedDirectories);
      } catch {}

      return {
        id: s.id,
        name: s.name,
        description: s.description,
        transport: s.transport as MCPTransport,
        commandOrEndpoint: s.commandOrEndpoint,
        args,
        env,
        allowedDirectories,
        status: s.status as any,
        isActivated: s.isActivated,
        tools: serverTools,
        logs: serverLogs,
        error: s.error ?? undefined,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      };
    });
  },

  async registerServer(payload: {
    name: string;
    description: string;
    transport: 'stdio' | 'streamable-http';
    commandOrEndpoint: string;
    args?: string[];
    env?: Record<string, string>;
    allowedDirectories?: string[];
  }): Promise<MCPServer> {
    const id = `mcp-${Date.now()}`;
    const now = new Date().toISOString();

    db.insert(schema.mcpServers).values({
      id,
      name: payload.name,
      description: payload.description,
      transport: payload.transport,
      commandOrEndpoint: payload.commandOrEndpoint,
      args: payload.args ? JSON.stringify(payload.args) : null,
      env: payload.env ? JSON.stringify(payload.env) : null,
      allowedDirectories: payload.allowedDirectories ? JSON.stringify(payload.allowedDirectories) : null,
      status: 'pending_validation',
      isActivated: false,
      error: null,
      createdAt: now,
      updatedAt: now,
    }).run();

    const logId = `log-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    db.insert(schema.mcpLogs).values({
      id: logId,
      serverId: id,
      timestamp: now,
      level: 'info',
      message: `Servidor registrado: ${payload.name} (${payload.transport.toUpperCase()}). Estado: pendiente de validación.`,
    }).run();

    const all = await this.getAll();
    const created = all.find((s) => s.id === id);
    if (!created) throw new Error('Error al registrar servidor MCP');
    return created;
  },

  async validateServer(id: string, organizationId = 'org-default'): Promise<{ success: boolean; message: string }> {
    const s = db.select().from(schema.mcpServers).where(eq(schema.mcpServers.id, id)).get();
    if (!s) {
      throw new NotFoundError('Servidor MCP', id);
    }

    const now = new Date().toISOString();

    if (s.transport !== 'stdio') throw new Error('El bridge local solo admite servidores MCP STDIO; streamable-http aún no está integrado.');
    let args: string[] = [];
    let env: Record<string, string> = {};
    let allowedDirectories: string[] = [];
    try {
      args = s.args ? JSON.parse(s.args) : [];
      env = s.env ? JSON.parse(s.env) : {};
      allowedDirectories = s.allowedDirectories ? JSON.parse(s.allowedDirectories) : [];
    } catch {
      throw new Error('La configuración de argumentos, entorno o directorios del servidor MCP no es JSON válido.');
    }
    const cwd = allowedDirectories[0];
    if (!cwd) throw new Error('Autoriza un directorio de trabajo antes de validar el servidor MCP.');

    try {
      await bridgeRequest('/mcp/spawn', {
        id: s.id, name: s.name, command: s.commandOrEndpoint, args, env, cwd,
      });
      const initialized = await bridgeRequest<any>('/mcp/call', {
        processId: s.id,
        request: { jsonrpc: '2.0', id: `init-${Date.now()}`, method: 'initialize', params: {
          protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'NEXORA', version: '1.0.0' },
        } },
      });
      if (initialized.error) throw new Error(initialized.error.message || 'Falló initialize MCP.');
      await bridgeRequest('/mcp/notify', { processId: s.id, notification: { jsonrpc: '2.0', method: 'notifications/initialized' } });
      const listed = await bridgeRequest<any>('/mcp/call', {
        processId: s.id, request: { jsonrpc: '2.0', id: `tools-${Date.now()}`, method: 'tools/list', params: {} },
      });
      if (listed.error) throw new Error(listed.error.message || 'No se pudieron enumerar herramientas MCP.');
      const tools = listed.result?.tools;
      if (!Array.isArray(tools)) throw new Error('El servidor MCP no devolvió una lista válida de herramientas.');
      db.delete(schema.mcpTools).where(eq(schema.mcpTools.serverId, id)).run();
      for (const tool of tools) {
        const isWriteOperation = tool.annotations?.readOnlyHint !== true;
        db.insert(schema.mcpTools).values({
          id: `${id}:${tool.name}`, serverId: id, name: tool.name,
          description: tool.description || '', inputSchema: JSON.stringify(tool.inputSchema || { type: 'object', properties: {} }),
          isWriteOperation, requiresApproval: isWriteOperation,
        }).run();
      }
    } catch (err: any) {
      db.update(schema.mcpServers).set({ status: 'error', isActivated: false, error: err.message, updatedAt: now }).where(eq(schema.mcpServers.id, id)).run();
      throw new Error(`No se pudo conectar con el bridge MCP: ${err.message}`);
    }

    db.update(schema.mcpServers)
      .set({
        status: 'connected',
        isActivated: true,
        error: null,
        updatedAt: now,
      })
      .where(eq(schema.mcpServers.id, id))
      .run();

    const logId = `log-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    db.insert(schema.mcpLogs).values({
      id: logId,
      serverId: id,
      timestamp: now,
      level: 'info',
        message: `Handshake real MCP completado. Se cargaron las herramientas anunciadas por el proceso STDIO.`,
    }).run();

    // Broadcast WS event
    wsManager.broadcast('mcp.connected', {
      serverId: id,
      serverName: s.name,
      transport: s.transport,
    }, organizationId);

    return {
      success: true,
      message: `Servidor MCP '${s.name}' validado y conectado correctamente.`,
    };
  },

  async toggleActivation(id: string, active: boolean, organizationId = 'org-default'): Promise<{ success: boolean }> {
    const s = db.select().from(schema.mcpServers).where(eq(schema.mcpServers.id, id)).get();
    if (!s) {
      throw new NotFoundError('Servidor MCP', id);
    }

    if (active && !s.isActivated) {
      await this.validateServer(id, organizationId);
      return { success: true };
    }
    const now = new Date().toISOString();

    if (!active && s.transport === 'stdio') {
      await bridgeRequest('/mcp/stop', { id }).catch(() => undefined);
    }

    db.update(schema.mcpServers)
      .set({
        isActivated: active,
        updatedAt: now,
      })
      .where(eq(schema.mcpServers.id, id))
      .run();

    const logId = `log-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    db.insert(schema.mcpLogs).values({
      id: logId,
      serverId: id,
      timestamp: now,
      level: 'info',
      message: active ? 'Servidor activado por el operador.' : 'Servidor desactivado.',
    }).run();

    if (!active) {
      wsManager.broadcast('mcp.disconnected', {
        serverId: id,
        serverName: s.name,
      }, organizationId);
    }

    return { success: true };
  },

  async delete(id: string): Promise<{ success: boolean }> {
    const s = db.select().from(schema.mcpServers).where(eq(schema.mcpServers.id, id)).get();
    if (!s) {
      throw new NotFoundError('Servidor MCP', id);
    }

    if (s.transport === 'stdio') await bridgeRequest('/mcp/stop', { id }).catch(() => undefined);

    db.delete(schema.mcpServers).where(eq(schema.mcpServers.id, id)).run();
    db.delete(schema.mcpTools).where(eq(schema.mcpTools.serverId, id)).run();
    db.delete(schema.mcpLogs).where(eq(schema.mcpLogs.serverId, id)).run();

    return { success: true };
  },

  async callTool(serverId: string, toolName: string, args: Record<string, unknown>, approvedByHuman = false) {
    const server = db.select().from(schema.mcpServers).where(eq(schema.mcpServers.id, serverId)).get();
    if (!server?.isActivated || server.transport !== 'stdio') throw new NotFoundError('Servidor MCP activo', serverId);
    const tool = db.select().from(schema.mcpTools).where(eq(schema.mcpTools.serverId, serverId)).all().find((item) => item.name === toolName);
    if (!tool) throw new NotFoundError('Herramienta MCP', toolName);
    if (tool.requiresApproval && !approvedByHuman) throw new Error(`La herramienta '${toolName}' requiere aprobación humana antes de ejecutarse.`);
    const response = await bridgeRequest<any>('/mcp/call', {
      processId: serverId,
      request: { jsonrpc: '2.0', id: `tool-${Date.now()}`, method: 'tools/call', params: { name: toolName, arguments: args } },
    });
    if (response.error) throw new Error(response.error.message || 'Falló la ejecución de la herramienta MCP.');
    return response.result;
  },
};
