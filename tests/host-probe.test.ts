import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('macOS host probe', () => {
  it('keeps process listing off the UI thread and finishes a large listing without hanging', () => {
    const app = readFileSync(path.join(root, 'apps/macos/Sources/ContextBridgeApp.swift'), 'utf8');
    expect(app).toContain('Task.detached');
    expect(app).toContain('HostProbe.integrationSnapshot');
    expect(app).not.toContain('waitUntilExit');
    expect(app).not.toContain('processList()');
    expect(app).toContain('self.preview = ""');
    expect(app).toContain('canCopyApprovedText');
    expect(app).toContain('Copied is not inserted');

    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-host-probe-'));
    const binary = path.join(dir, 'host-probe-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/HostProbe.swift'),
        path.join(root, 'apps/macos/Tests/HostProbeCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    const output = execFileSync(binary, { encoding: 'utf8', timeout: 10_000 });
    expect(output.trim()).toBe('host-probe-ok');
  });
});
