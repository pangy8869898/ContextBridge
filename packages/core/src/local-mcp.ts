import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { resolveMcpToken } from './mcp-stdio.js';
import type { ContextStore } from './store.js';

function tokenFile(storage: string, client: string) {
  return path.join(storage, 'config', client + '-mcp.env');
}

export function localCredential(store: ContextStore, client: string) {
  if (client !== 'cursor' && client !== 'chatgpt') return undefined;
  const principal = store.authenticateMcp(
    resolveMcpToken({}, tokenFile(store.storageRoot, client)),
  );
  return principal?.clientId === client ? principal : undefined;
}

export function syncLaunchers(storage: string, apply: boolean, home = homedir()) {
  const cli = path.resolve(storage, 'runtime/packages/core/dist/cli.js');
  const cursor = path.join(home, '.cursor/mcp.json');
  const codex = path.join(home, '.codex/config.toml');
  const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
  const original = read(cursor);
  const config = original ? JSON.parse(original) : {};
  const object = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value);
  if (!object(config) || (config.mcpServers !== undefined && !object(config.mcpServers)))
    throw new Error('Invalid Cursor MCP configuration.');
  const args = (client: string) => [
    cli,
    'mcp-stdio',
    '--token-file',
    path.resolve(tokenFile(storage, client)),
  ];
  const url = 'http://127.0.0.1:47321/mcp';
  config.mcpServers ??= {};
  config.mcpServers.contextbridge = {
    type: 'stdio',
    command: process.execPath,
    args: args('cursor'),
    env: { CONTEXTBRIDGE_MCP_URL: url },
  };
  const toml = read(codex);
  // Replace only the two managed sections. Refuse ambiguous layouts.
  if (
    /"""|'''|^\s*\[.*["']contextbridge["']|^\s*(?:mcp_servers\.)?contextbridge\s*[.=]/m.test(toml)
  )
    throw new Error('Unsupported Codex TOML layout. No files changed.');
  const kept = toml
    .split(/(?=^\s*\[)/m)
    .filter((section) => !/^\s*\[mcp_servers\.contextbridge(?:\.env)?\]\s*(?:#.*)?$/m.test(section))
    .join('');
  const next =
    kept.trimEnd() +
    '\n\n[mcp_servers.contextbridge]\ncommand = ' +
    JSON.stringify(process.execPath) +
    '\nargs = ' +
    JSON.stringify(args('chatgpt')) +
    '\n[mcp_servers.contextbridge.env]\nCONTEXTBRIDGE_MCP_URL = "' +
    url +
    '"\n';
  const entries = [
    [cursor, original, JSON.stringify(config, null, 2) + '\n'],
    [codex, toml, next],
  ] as const;
  const changed = entries.filter(([, before, after]) => before !== after);
  if (apply) {
    if (!existsSync(cli)) throw new Error('Run install-runtime first.');
    for (const [file, before, after] of changed) {
      mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      if (before)
        writeFileSync(file + '.cb-backup-' + Date.now(), before, { flag: 'wx', mode: 0o600 });
      const temp = file + '.cb-' + process.pid;
      writeFileSync(temp, after, { flag: 'wx', mode: 0o600 });
      renameSync(temp, file);
    }
  }
  return { apply, cli, url, changed: changed.map(([file]) => file) };
}
