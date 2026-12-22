import { cpSync, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface InstalledRuntime {
  root: string;
  cli: string;
  node: string;
}

/**
 * Copy the built Core into the storage directory so MCP launchers do not
 * depend on a checkout path. Tokens are not copied.
 */
export function installRuntime(input: { storage: string; from?: string }): InstalledRuntime {
  const source = resolveRuntimeSource(input.from);
  const root = path.join(input.storage, 'runtime');
  const staging = path.join(input.storage, `runtime-staging-${process.pid}`);
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(path.join(staging, 'packages/core/node_modules/@contextbridge'), { recursive: true });
  mkdirSync(path.join(staging, 'packages/protocol/node_modules'), { recursive: true });
  mkdirSync(path.join(staging, 'packages/privacy'), { recursive: true });
  copyPackage(source.core, path.join(staging, 'packages/core'));
  copyPackage(source.protocol, path.join(staging, 'packages/protocol'));
  copyPackage(source.privacy, path.join(staging, 'packages/privacy'));
  cpSync(path.join(staging, 'packages/protocol'), path.join(staging, 'packages/core/node_modules/@contextbridge/protocol'), {
    recursive: true,
  });
  cpSync(path.join(staging, 'packages/privacy'), path.join(staging, 'packages/core/node_modules/@contextbridge/privacy'), {
    recursive: true,
  });
  const zod = source.zod;
  cpSync(zod, path.join(staging, 'packages/protocol/node_modules/zod'), { recursive: true });
  mkdirSync(path.join(staging, 'packages/core/node_modules/@contextbridge/protocol/node_modules'), {
    recursive: true,
  });
  cpSync(zod, path.join(staging, 'packages/core/node_modules/@contextbridge/protocol/node_modules/zod'), {
    recursive: true,
  });
  if (source.dashboard) {
    mkdirSync(path.join(staging, 'apps/dashboard'), { recursive: true });
    cpSync(source.dashboard, path.join(staging, 'apps/dashboard'), { recursive: true });
  }
  const stagedCli = path.join(staging, 'packages/core/dist/cli.js');
  if (!existsSync(stagedCli)) {
    rmSync(staging, { recursive: true, force: true });
    throw new Error('The installed runtime is missing the Core CLI. Run pnpm run build first.');
  }
  rmSync(root, { recursive: true, force: true });
  renameSync(staging, root);
  const cli = path.join(root, 'packages/core/dist/cli.js');
  return { root, cli, node: process.execPath };
}

function copyPackage(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(path.join(from, 'package.json'), path.join(to, 'package.json'));
  const dist = path.join(from, 'dist');
  if (!existsSync(dist)) {
    throw new Error(`Missing ${dist}. Run pnpm run build first.`);
  }
  cpSync(dist, path.join(to, 'dist'), { recursive: true });
}

function resolveRuntimeSource(from?: string): {
  core: string;
  protocol: string;
  privacy: string;
  zod: string;
  dashboard: string | undefined;
} {
  const start = from && from.length > 0 ? path.resolve(from) : path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    start,
    path.resolve(start, '..'),
    path.resolve(start, '../..'),
    path.resolve(start, '../../..'),
    path.resolve(start, '../../../..'),
  ];
  for (const candidate of candidates) {
    const core = firstExisting([
      path.join(candidate, 'packages/core'),
      candidate.endsWith(`${path.sep}core`) ? candidate : '',
      path.join(candidate, 'runtime/packages/core'),
    ]);
    if (!core || !existsSync(path.join(core, 'dist/cli.js'))) continue;
    const base = path.dirname(path.dirname(core));
    const protocol = firstExisting([
      path.join(base, 'packages/protocol'),
      path.join(core, 'node_modules/@contextbridge/protocol'),
    ]);
    const privacy = firstExisting([
      path.join(base, 'packages/privacy'),
      path.join(core, 'node_modules/@contextbridge/privacy'),
    ]);
    if (!protocol || !privacy) continue;
    const require = createRequire(path.join(protocol, 'package.json'));
    const zod = path.dirname(require.resolve('zod/package.json'));
    const dashboard = firstExisting([path.join(base, 'apps/dashboard'), path.join(candidate, 'apps/dashboard')]);
    return { core, protocol, privacy, zod, dashboard };
  }
  throw new Error('Could not find a built ContextBridge Core to install.');
}

function firstExisting(paths: string[]): string | undefined {
  return paths.find((item) => item.length > 0 && existsSync(item));
}
