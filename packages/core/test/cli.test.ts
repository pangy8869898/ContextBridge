import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { sealPacket } from '@contextbridge/protocol';
import { describe, expect, it } from 'vitest';

import { main } from '../src/index.js';
import { tempDir } from './helpers.js';

describe('CLI', () => {
  it('runs the file handoff without a model and links a reply', () => {
    const dir = tempDir();
    const storage = path.join(dir, 'storage');
    const projectRoot = path.join(dir, 'project');
    mkdirSync(projectRoot);
    const stdout: string[] = [];
    const stderr: string[] = [];
    const io = {
      stdout: (line: string) => stdout.push(line),
      stderr: (line: string) => stderr.push(line),
    };
    const run = (args: string[]): number => main(['--storage', storage, '--json', ...args], io);
    expect(run(['init'])).toBe(0);
    expect(run(['project', 'create', '--name', 'Demo', '--root', projectRoot])).toBe(0);
    const project = JSON.parse(stdout.at(-1) ?? '{}') as { id: string };
    expect(
      run([
        'packet',
        'create',
        '--project',
        project.id,
        '--client',
        'chatgpt',
        '--ref',
        'https://chatgpt.com/c/example',
        '--title',
        'Parser',
        '--message',
        'user:Write a small parser.',
        '--message',
        'assistant:Use recursive descent.',
      ]),
    ).toBe(0);
    const packet = JSON.parse(stdout.at(-1) ?? '{}') as { id: string; sha256: string };
    expect(run(['privacy', 'scan', packet.id])).toBe(0);
    expect(stdout.at(-1)).toContain('does not mean');
    expect(
      run([
        'transfer',
        'prepare',
        '--packet',
        packet.id,
        '--destination',
        'claude-code',
        '--root',
        projectRoot,
      ]),
    ).toBe(0);
    const transfer = JSON.parse(stdout.at(-1) ?? '{}') as { id: string };
    expect(run(['transfer', 'confirm', transfer.id])).toBe(1);
    expect(stderr.at(-1)).toContain('CONFIRMATION_REQUIRED');
    expect(run(['transfer', 'confirm', transfer.id, '--confirm'])).toBe(0);
    expect(run(['transfer', 'export', transfer.id])).toBe(0);
    const exported = JSON.parse(stdout.at(-1) ?? '{}') as {
      jsonPath: string;
      sha256: string;
      paste: string;
    };
    expect(exported.sha256).toBe(packet.sha256);
    expect(exported.paste).toContain('has not started claude-code');
    expect(JSON.parse(readFileSync(exported.jsonPath, 'utf8')).canonical_sha256).toBe(
      packet.sha256,
    );
    const replyPath = path.join(dir, 'reply.json');
    const reply = storeReply(packet.id);
    writeReply(replyPath, reply);
    expect(run(['reply', 'import', '--file', replyPath])).toBe(0);
    stdout.length = 0;
    expect(run(['history', '--project', project.id])).toBe(0);
    const history = JSON.parse(stdout.at(-1) ?? '{}') as {
      packets: { id: string; parentPacketId: string | null }[];
      receipts: { check: string; detail: string }[];
    };
    expect(history.packets.some((item) => item.parentPacketId === packet.id)).toBe(true);
    expect(history.receipts.some((receipt) => receipt.check === 'reply_parent_linked')).toBe(true);
    expect(history.receipts.some((receipt) => receipt.check === 'file_integrity_verified')).toBe(
      true,
    );
    expect(JSON.stringify(history)).not.toContain('submitted-to-model');
  });

  it('installs a runtime that does not depend on the checkout path', () => {
    const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const cli = path.join(repo, 'packages/core/dist/cli.js');
    if (!existsSync(cli)) {
      throw new Error('Missing packages/core/dist/cli.js. Run pnpm run build first.');
    }
    const storage = path.join(tempDir(), 'storage');
    const stdout: string[] = [];
    const code = main(['--storage', storage, '--json', 'install-runtime'], {
      stdout: (line) => stdout.push(line),
      stderr: () => undefined,
    });
    expect(code).toBe(0);
    const installed = JSON.parse(stdout.join('\n')) as { cli: string; root: string };
    expect(installed.cli.startsWith(storage)).toBe(true);
    expect(existsSync(installed.cli)).toBe(true);
    let usage = '';
    try {
      execFileSync(process.execPath, [installed.cli], { encoding: 'utf8' });
    } catch (error) {
      const failed = error as { stdout?: string; stderr?: string };
      usage = `${failed.stdout ?? ''}${failed.stderr ?? ''}`;
    }
    expect(usage).toContain('ContextBridge moves selected text');
    const upgrade = main(['--storage', storage, '--json', 'install-runtime'], {
      stdout: (line) => stdout.push(line),
      stderr: () => undefined,
    });
    expect(upgrade).toBe(0);
    expect(existsSync(installed.cli)).toBe(true);
    const fromInstalled: string[] = [];
    const upgraded = execFileSync(process.execPath, [installed.cli, '--storage', storage, '--json', 'install-runtime'], {
      encoding: 'utf8',
    });
    fromInstalled.push(upgraded);
    expect(existsSync(installed.cli)).toBe(true);
    expect(JSON.parse(fromInstalled.join('')).cli).toBe(installed.cli);
  });
});

function storeReply(parentId: string): string {
  const messageId = randomUUID();
  return sealPacket({
    schema: 'contextbridge.packet/1',
    id: randomUUID(),
    parent_id: parentId,
    created_at: '2026-12-15T21:00:00.000Z',
    source_client: 'claude-code',
    source_ref: 'cli reply',
    messages: [
      {
        id: messageId,
        role: 'assistant',
        text: 'Implemented the parser.',
        ordinal: 0,
        source_message_id: '',
        captured_at: '2026-12-15T21:00:00.000Z',
      },
    ],
    artifacts: [],
    selection: { message_ids: [messageId], artifact_ids: [] },
  }).envelopeCanonical;
}

function writeReply(file: string, contents: string): void {
  writeFileSync(file, contents);
}
