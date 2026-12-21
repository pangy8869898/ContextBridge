import { chmodSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

export type CoreStartDecision = 'use' | 'start' | 'leave' | 'conflict';

/**
 * Whether this app may start a Core.
 * `use` means one is already healthy.
 * `leave` means the port is open, health failed, and a recorded process is still alive.
 * `conflict` means the port is open without a ContextBridge health response and no recorded process is alive.
 * `start` means nothing is listening. A live pid with a closed port is treated as stale, including pid reuse.
 */
export function decideCoreStart(input: {
  healthOk: boolean;
  portOpen: boolean;
  recordedProcessAlive: boolean;
}): CoreStartDecision {
  if (input.healthOk) return 'use';
  if (input.portOpen && input.recordedProcessAlive) return 'leave';
  if (input.portOpen) return 'conflict';
  return 'start';
}

export function writeCorePid(file: string, pid: number, port: number): void {
  writeFileSync(file, `${JSON.stringify({ pid, port })}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
}

export function readCorePid(file: string): { pid: number; port: number } | null {
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as { pid?: unknown; port?: unknown };
    if (typeof record.pid !== 'number' || typeof record.port !== 'number') return null;
    return { pid: record.pid, port: record.port };
  } catch {
    return null;
  }
}

export function clearCorePid(file: string, pid: number): void {
  const current = readCorePid(file);
  if (current?.pid !== pid) return;
  try {
    unlinkSync(file);
  } catch {
    // The file is already gone.
  }
}
