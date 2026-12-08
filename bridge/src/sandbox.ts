import path from 'path';
import fs from 'fs';
import { AuthorizedMcpServer, SpawnRequest } from './types.js';

type ValidationResult = { valid: true; server: AuthorizedMcpServer } | { valid: false; reason: string };

function realPath(targetPath: string): string | undefined {
  try {
    return fs.realpathSync.native(path.resolve(targetPath));
  } catch {
    return undefined;
  }
}

function sameRecord(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length &&
    leftKeys.every((key, index) => key === rightKeys[index] && left[key] === right[key]);
}

export class SecuritySandbox {
  private authorizedDirs: string[];
  private readonly authorizedServers: AuthorizedMcpServer[];

  constructor(authorizedDirs: string[] = [], authorizedServers: AuthorizedMcpServer[] = []) {
    this.authorizedDirs = this.resolveAuthorizedDirectories(authorizedDirs);
    this.authorizedServers = authorizedServers.map((server) => this.resolveAuthorizedServer(server));
  }

  private resolveAuthorizedDirectories(dirs: string[]): string[] {
    return dirs.map((dir) => {
      const resolved = realPath(dir);
      if (!resolved || !fs.statSync(resolved).isDirectory()) {
        throw new Error(`Directorio autorizado inexistente o inválido: '${dir}'.`);
      }
      return resolved;
    });
  }

  private resolveAuthorizedServer(server: AuthorizedMcpServer): AuthorizedMcpServer {
    if (!path.isAbsolute(server.command)) {
      throw new Error(`El ejecutable autorizado para '${server.id}' debe ser una ruta absoluta.`);
    }
    const command = realPath(server.command);
    if (!command || !fs.statSync(command).isFile()) {
      throw new Error(`El ejecutable autorizado para '${server.id}' no existe o no es un archivo.`);
    }
    const cwd = realPath(server.cwd);
    if (!cwd || !fs.statSync(cwd).isDirectory()) {
      throw new Error(`El directorio de trabajo autorizado para '${server.id}' no existe.`);
    }
    return { ...server, command, cwd, args: [...server.args], env: { ...(server.env || {}) } };
  }

  public setAuthorizedDirectories(dirs: string[]) {
    this.authorizedDirs = this.resolveAuthorizedDirectories(dirs);
  }

  public getAuthorizedDirectories(): string[] {
    return [...this.authorizedDirs];
  }

  public validateServer(request: SpawnRequest): ValidationResult {
    const approved = this.authorizedServers.find((server) => server.id === request.id);
    if (!approved) {
      return { valid: false, reason: `Servidor MCP '${request.id}' no permitido por política de Sandbox: no está en la lista de configuraciones autorizadas.` };
    }

    const requestCommand = realPath(request.command);
    const requestCwd = request.cwd ? realPath(request.cwd) : undefined;
    const requestArgs = request.args || [];
    const requestEnv = request.env || {};
    const approvedEnv = approved.env || {};
    const exactMatch = request.name === approved.name &&
      requestCommand === approved.command &&
      requestCwd === approved.cwd &&
      requestArgs.length === approved.args.length &&
      requestArgs.every((arg, index) => arg === approved.args[index]) &&
      sameRecord(requestEnv, approvedEnv);

    if (!exactMatch) {
      return { valid: false, reason: `La configuración del servidor MCP '${request.id}' no coincide exactamente con la aprobada localmente.` };
    }

    const pathCheck = this.validatePath(approved.cwd);
    if (!pathCheck.valid) return { valid: false, reason: pathCheck.reason || 'Directorios de trabajo fuera del sandbox autorizado.' };
    return { valid: true, server: approved };
  }

  public validatePath(targetPath: string): { valid: boolean; reason?: string } {
    const resolved = targetPath ? realPath(targetPath) : undefined;
    if (!resolved) {
      return { valid: false, reason: `Ruta '${targetPath}' inexistente o no resoluble.` };
    }

    const isAuthorized = this.authorizedDirs.some((dir) => {
      const relative = path.relative(dir, resolved);
      return relative === '' || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative));
    });

    if (!isAuthorized) {
      return {
        valid: false,
        reason: this.authorizedDirs.length === 0
          ? `Ruta '${targetPath}' denegada: no hay directorios autorizados configurados.`
          : `Ruta '${targetPath}' fuera del sandbox autorizado. Directorios permitidos: ${this.authorizedDirs.join('; ')}`,
      };
    }

    return { valid: true };
  }
}
