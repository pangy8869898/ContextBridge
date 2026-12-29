#!/usr/bin/env node
/**
 * Local development launcher.
 * Starts a Core on a separate storage directory and the showcase Vite server.
 * Does not use ~/.contextbridge and does not edit AI application configuration.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const storage = path.resolve(process.env.CONTEXTBRIDGE_DEV_STORAGE ?? path.join(repo, '.tmp', 'contextbridge-dev'));
const corePort = Number(process.env.CONTEXTBRIDGE_DEV_PORT ?? 47322);
const uiPort = Number(process.env.CONTEXTBRIDGE_DEV_UI_PORT ?? 4173);
const coreUrl = `http://127.0.0.1:${corePort}`;

if (!Number.isInteger(corePort) || corePort < 1 || corePort > 65535) {
  fail('CONTEXTBRIDGE_DEV_PORT must be a TCP port.');
}
if (!Number.isInteger(uiPort) || uiPort < 1 || uiPort > 65535) {
  fail('CONTEXTBRIDGE_DEV_UI_PORT must be a TCP port.');
}
if (storage === path.join(process.env.HOME ?? '', '.contextbridge')) {
  fail('Development storage must not be the personal ~/.contextbridge directory.');
}

const children = [];

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

await main();

async function main() {
  await run(bin('tsc'), ['-b', 'packages/core', '--pretty', 'false']);
  await ensureDevStore();
  if (await portOpen(corePort)) {
    const health = await readHealth();
    if (!health) fail(`Port ${corePort} is in use and is not a healthy ContextBridge Core.`);
    log(`Reusing the development Core already listening on ${coreUrl}/`);
  } else {
    const core = spawn(
      process.execPath,
      [path.join(repo, 'packages/core/dist/cli.js'), '--storage', storage, 'serve', '--port', String(corePort)],
      { cwd: repo, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    children.push(core);
    core.stdout.on('data', (chunk) => process.stdout.write(chunk));
    core.stderr.on('data', (chunk) => process.stderr.write(chunk));
    core.on('exit', (code) => {
      if (code) shutdown(code);
    });
    await waitForHealth();
  }

  if (await portOpen(uiPort)) {
    fail(`Port ${uiPort} is already in use. Stop that process, then run pnpm dev again.`);
  }

  const viteBin = path.join(repo, 'apps/showcase/node_modules/.bin/vite');
  if (!existsSync(viteBin)) fail('Showcase dependencies are missing. Run pnpm install.');
  const vite = spawn(viteBin, ['--host', '127.0.0.1', '--port', String(uiPort), '--strictPort'], {
    cwd: path.join(repo, 'apps/showcase'),
    stdio: 'inherit',
    env: {
      ...process.env,
      CONTEXTBRIDGE_DEV_CORE: coreUrl,
      CONTEXTBRIDGE_DEV_STORAGE: storage,
    },
  });
  children.push(vite);
  vite.on('exit', (code) => shutdown(code ?? 0));

  log(`Development UI: http://127.0.0.1:${uiPort}/#develop`);
  log(`Development Core: ${coreUrl}/`);
  log('The simulated demo stays at #demo. Live data is only in Development.');
  log('This process uses a separate development database. It does not open ~/.contextbridge.');
}

async function ensureDevStore() {
  mkdirSync(storage, { recursive: true, mode: 0o700 });
  const { ContextStore } = await import(pathToFileURL(path.join(repo, 'packages/core/dist/index.js')).href);
  const store = ContextStore.open(storage);
  try {
    let projects = store.listProjects().filter((project) => !project.archivedAt);
    if (projects.length === 0) {
      store.createProject({ name: 'Development' });
      projects = store.listProjects();
    }
    const seedId = projects[0].id;
    for (const clientId of ['cursor', 'chatgpt']) {
      const file = path.join(storage, 'config', `${clientId}-mcp.env`);
      if (existsSync(file)) continue;
      const created = store.createMcpCredential({
        clientId,
        label: `Development ${clientId}`,
        projectIds: [seedId],
      });
      writeFileSync(file, `CONTEXTBRIDGE_MCP_TOKEN=${created.token}\n`, { mode: 0o600 });
    }
  } finally {
    store.close();
  }
}

async function waitForHealth() {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (await readHealth()) return;
    await sleep(150);
  }
  fail(`The development Core did not become healthy on ${coreUrl}/`);
}

async function readHealth() {
  try {
    const response = await fetch(`${coreUrl}/api/v1/health`);
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port }, () => {
      socket.end();
      resolve(true);
    });
    socket.on('error', () => resolve(false));
  });
}

function bin(name) {
  const local = path.join(repo, 'node_modules/.bin', name);
  return existsSync(local) ? local : name;
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: repo, stdio: 'inherit' });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
  });
}

function shutdown(code) {
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM');
  }
  process.exit(code);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function log(line) {
  process.stdout.write(`${line}\n`);
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}
