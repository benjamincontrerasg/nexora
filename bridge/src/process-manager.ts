import { spawn, ChildProcess } from 'child_process';
import { SecuritySandbox } from './sandbox.js';
import { MCPProcessInfo, SpawnRequest, JSONRPCRequest, JSONRPCResponse } from './types.js';

interface ActiveProcess {
  info: MCPProcessInfo;
  process: ChildProcess;
  buffer: string;
  pendingRequests: Map<string | number, (response: JSONRPCResponse) => void>;
}

export class MCPProcessManager {
  private processes: Map<string, ActiveProcess> = new Map();
  private sandbox: SecuritySandbox;

  constructor(sandbox: SecuritySandbox) {
    this.sandbox = sandbox;
  }

  public listProcesses(): MCPProcessInfo[] {
    return Array.from(this.processes.values()).map((p) => p.info);
  }

  public getProcess(id: string): MCPProcessInfo | undefined {
    return this.processes.get(id)?.info;
  }

  public spawnProcess(req: SpawnRequest): MCPProcessInfo {
    // Only launch a complete server definition approved in the local bridge configuration.
    const serverCheck = this.sandbox.validateServer(req);
    if (!serverCheck.valid) {
      throw new Error(serverCheck.reason);
    }
    const server = serverCheck.server;
    // Stop existing process if running with same id
    if (this.processes.has(req.id)) {
      this.stopProcess(req.id);
    }

    const child = spawn(server.command, server.args, {
      cwd: server.cwd,
      // Do not leak backend/bridge credentials or arbitrary host environment to child code.
      env: { ...(server.env || {}) },
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });

    const info: MCPProcessInfo = {
      id: req.id,
      name: req.name,
      command: server.command,
      args: server.args,
      pid: child.pid,
      status: 'running',
      startedAt: new Date().toISOString(),
      defaultTimeoutMs: 10000,
    };

    const active: ActiveProcess = {
      info,
      process: child,
      buffer: '',
      pendingRequests: new Map(),
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      active.buffer += chunk.toString('utf8');
      const lines = active.buffer.split('\n');
      active.buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed: JSONRPCResponse = JSON.parse(trimmed);
          if (parsed.id !== undefined && active.pendingRequests.has(parsed.id)) {
            const resolver = active.pendingRequests.get(parsed.id)!;
            active.pendingRequests.delete(parsed.id);
            resolver(parsed);
          }
        } catch {
          // stdout might include debug logging from MCP server
        }
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      const errStr = chunk.toString('utf8').trim();
      if (errStr) {
        info.lastError = errStr;
      }
    });

    child.on('exit', (code) => {
      info.status = 'stopped';
      info.lastError = code !== 0 ? `Proceso finalizado con código ${code}` : undefined;
    });

    child.on('error', (err) => {
      info.status = 'error';
      info.lastError = err.message;
    });

    this.processes.set(req.id, active);
    return info;
  }

  public async sendJSONRPC(processId: string, req: JSONRPCRequest, timeoutMs?: number): Promise<JSONRPCResponse> {
    const active = this.processes.get(processId);
    if (!active || active.info.status !== 'running') {
      throw new Error(`Proceso MCP '${processId}' no está en ejecución.`);
    }

    const effectiveTimeout = timeoutMs || active.info.defaultTimeoutMs || 10000;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        active.pendingRequests.delete(req.id);
        reject(new Error(`Timeout de comunicación JSON-RPC (${effectiveTimeout}ms) con proceso '${processId}'`));
      }, effectiveTimeout);

      active.pendingRequests.set(req.id, (res) => {
        clearTimeout(timer);
        resolve(res);
      });

      try {
        active.process.stdin?.write(JSON.stringify(req) + '\n');
      } catch (err: any) {
        clearTimeout(timer);
        active.pendingRequests.delete(req.id);
        reject(err);
      }
    });
  }

  public notifyProcess(processId: string, notification: { jsonrpc: '2.0'; method: string; params?: unknown }): void {
    const active = this.processes.get(processId);
    if (!active || active.info.status !== 'running') throw new Error(`Proceso MCP '${processId}' no está en ejecución.`);
    active.process.stdin?.write(JSON.stringify(notification) + '\n');
  }

  public stopProcess(id: string): boolean {
    const active = this.processes.get(id);
    if (!active) return false;

    try {
      active.process.kill('SIGTERM');
      active.info.status = 'stopped';
      this.processes.delete(id);
      return true;
    } catch {
      return false;
    }
  }

  public stopAll() {
    for (const [id] of this.processes) {
      this.stopProcess(id);
    }
  }
}

