import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('hybrid workspace', () => {
  it('keeps official web panels, isolated stores, and native orchestration distinct', () => {
    const view = readFileSync(path.join(root, 'apps/macos/Sources/WorkspaceView.swift'), 'utf8');
    const web = readFileSync(path.join(root, 'apps/macos/Sources/OfficialWebPanel.swift'), 'utf8');
    const store = readFileSync(path.join(root, 'apps/macos/Sources/WebPanelStore.swift'), 'utf8');
    expect(view).toContain('OfficialWebPanel');
    expect(view).toContain('Official web panel');
    expect(view).toContain('Cursor is not embedded');
    expect(web).not.toContain('click()');
    expect(store).toContain('WKWebsiteDataStore(forIdentifier:');
    expect(store).toContain('https://chatgpt.com/');
    expect(store).toContain('https://grok.com/');
    expect(store).toContain('.openai.com');
    expect(store).toContain('.x.ai');
    expect(store).toContain('github.com');
    expect(store).not.toContain('Grok Bot');
    expect(web).toContain('observe(\\.url');
    expect(web).toContain('href != lastHref');
    expect(readFileSync(path.join(root, 'apps/macos/Sources/WorkspaceActions.swift'), 'utf8')).toContain(
      'if observedWebURLs[clientId] == href { return }',
    );

    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-workspace-'));
    const layoutBin = path.join(dir, 'workspace-layout-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        layoutBin,
        path.join(root, 'apps/macos/Sources/WorkspaceLayout.swift'),
        path.join(root, 'apps/macos/Sources/WindowArranger.swift'),
        path.join(root, 'apps/macos/Tests/WorkspaceLayoutCheck.swift'),
        '-framework',
        'AppKit',
        '-framework',
        'ApplicationServices',
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(layoutBin, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('workspace-layout-ok');

    const identityBin = path.join(dir, 'conversation-identity-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        identityBin,
        path.join(root, 'apps/macos/Sources/ConversationIdentity.swift'),
        path.join(root, 'apps/macos/Sources/WebPanelStore.swift'),
        path.join(root, 'apps/macos/Tests/ConversationIdentityCheck.swift'),
        '-framework',
        'WebKit',
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(identityBin, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe(
      'conversation-identity-ok',
    );
  });
});
