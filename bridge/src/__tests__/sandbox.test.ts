import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SecuritySandbox } from '../sandbox.js';
import { AuthorizedMcpServer, SpawnRequest } from '../types.js';

const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'nexora-sandbox-'));
const safeDirectory = path.join(fixtureRoot, 'safe');
const outsideDirectory = path.join(fixtureRoot, 'outside');
const server: AuthorizedMcpServer = {
  id: 'filesystem',
  name: 'Filesystem',
  command: process.execPath,
  args: ['server.js', '--version=1.2.3'],
  cwd: safeDirectory,
  env: { API_KEY: 'local-secret' },
};
const request: SpawnRequest = { ...server };

beforeAll(() => {
  fs.mkdirSync(safeDirectory);
  fs.mkdirSync(outsideDirectory);
  fs.writeFileSync(path.join(safeDirectory, 'data.json'), '{}');
  fs.writeFileSync(path.join(outsideDirectory, 'private.json'), '{}');
});

afterAll(() => fs.rmSync(fixtureRoot, { recursive: true, force: true }));

describe('Local Agent Security Sandbox', () => {
  it('denies MCP servers unless their full configuration is approved', () => {
    const sandbox = new SecuritySandbox([safeDirectory]);
    expect(sandbox.validateServer(request).valid).toBe(false);
    expect(new SecuritySandbox([], [server]).validateServer(request).valid).toBe(false);
  });

  it('accepts only the exact approved MCP server definition', () => {
    const sandbox = new SecuritySandbox([safeDirectory], [server]);
    expect(sandbox.validateServer(request).valid).toBe(true);
    expect(sandbox.validateServer({ ...request, args: [...server.args, '--eval=bad'] }).valid).toBe(false);
    expect(sandbox.validateServer({ ...request, cwd: outsideDirectory }).valid).toBe(false);
    expect(sandbox.validateServer({ ...request, env: { ...server.env, NODE_OPTIONS: '--require=bad' } }).valid).toBe(false);
  });

  it('fails closed without authorized directories and confines real paths', () => {
    expect(new SecuritySandbox().validatePath(safeDirectory).valid).toBe(false);
    const sandbox = new SecuritySandbox([safeDirectory]);
    expect(sandbox.validatePath(path.join(safeDirectory, 'data.json')).valid).toBe(true);
    expect(sandbox.validatePath(path.join(outsideDirectory, 'private.json')).valid).toBe(false);
  });
});
