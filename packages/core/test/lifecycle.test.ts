import { statSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ContextStore, startServer } from '../src/index.js';
import { decideCoreStart, readCorePid } from '../src/lifecycle.js';
import { tempDir } from './helpers.js';

describe('core lifecycle', () => {
  it('starts only when nothing healthy is already owned or listening', () => {
    expect(decideCoreStart({ healthOk: true, portOpen: true, recordedProcessAlive: true })).toBe('use');
    expect(decideCoreStart({ healthOk: false, portOpen: true, recordedProcessAlive: true })).toBe('leave');
    expect(decideCoreStart({ healthOk: false, portOpen: true, recordedProcessAlive: false })).toBe('conflict');
    expect(decideCoreStart({ healthOk: false, portOpen: false, recordedProcessAlive: false })).toBe('start');
    expect(decideCoreStart({ healthOk: false, portOpen: false, recordedProcessAlive: true })).toBe('start');
  });

  it('records the listening process and removes that record on shutdown', async () => {
    const store = ContextStore.open(path.join(tempDir(), 'storage'));
    const running = await startServer(store, { port: 0, log: () => undefined });
    const record = readCorePid(path.join(store.storageRoot, 'core.pid'));
    expect(record).toEqual({ pid: process.pid, port: running.port });
    expect(statSync(path.join(store.storageRoot, 'core.pid')).mode & 0o777).toBe(0o600);
    await running.close();
    expect(readCorePid(path.join(store.storageRoot, 'core.pid'))).toBeNull();
    store.close();
  });
});
