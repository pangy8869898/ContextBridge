import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('native ChatGPT and Cursor handoff', () => {
  it('keeps transfers user-triggered and does not press Send', () => {
    const app = readFileSync(path.join(root, 'apps/macos/Sources/ContextBridgeApp.swift'), 'utf8');
    const transfer = readFileSync(path.join(root, 'apps/macos/Sources/TransferActions.swift'), 'utf8');
    const bridge = readFileSync(path.join(root, 'apps/macos/Sources/NativeBridge.swift'), 'utf8');
    const insertion = readFileSync(path.join(root, 'apps/macos/Sources/ComposerInsertion.swift'), 'utf8');
    const draft = readFileSync(path.join(root, 'apps/macos/Sources/ComposerDraft.swift'), 'utf8');
    const view = readFileSync(path.join(root, 'apps/macos/Sources/TransferView.swift'), 'utf8');
    const plist = readFileSync(path.join(root, 'apps/macos/Info.plist'), 'utf8');
    expect(app).toContain('TransferRoot()');
    const hotkeys = readFileSync(path.join(root, 'apps/macos/Sources/HotKeyCenter.swift'), 'utf8');
    expect(app).toContain('MenuBarExtra');
    expect(app).toContain('sendToCursor');
    expect(app).toContain('Current Project');
    expect(app).toContain('Send Latest Response');
    expect(app).toContain('Return Task Result');
    expect(view).toContain('Send to Cursor');
    expect(view).toContain('Send to ChatGPT');
    expect(view).toContain('Send Latest Response');
    expect(view).toContain('Return Task Result');
    expect(view).toContain('Paused workspace experiments');
    expect(view).toContain('Shortcuts');
    expect(bridge).toContain('components.scheme = "cursor"');
    expect(bridge).toContain('anysphere.cursor-deeplink');
    expect(bridge).toContain('Create chat with prompt');
    expect(bridge).toContain('ComposerInsertion.insert');
    expect(bridge).toContain('copyLatestChatGPTResponse');
    expect(bridge).toContain('title == "Copy"');
    expect(bridge).not.toContain('title == "Send"');
    expect(bridge).not.toContain('click()');
    expect(insertion).toContain('The intended ChatGPT conversation could not be verified.');
    expect(insertion).toContain('independentReadback');
    expect(insertion).toContain('AXManualAccessibility');
    expect(insertion).toContain('maxDepth = 40');
    expect(insertion).toContain('Send follow-up');
    expect(insertion).toContain('urlForApplication');
    expect(insertion).toContain('NSWorkspace.shared.open');
    expect(insertion).toContain('The destination application is not frontmost.');
    expect(insertion).toContain('The existing draft was not preserved.');
    expect(insertion).toContain('Insertion could not be verified.');
    expect(draft).toContain('Ask ChatGPT');
    expect(insertion).not.toContain('kAXPressAction');
    expect(insertion).not.toContain('virtualKey');
    expect(draft).toContain('matchesReadback');
    expect(draft).toContain('draftPreserved');
    expect(transfer).toContain('Send was not pressed');
    expect(transfer).toContain('Create Chat was not pressed');
    expect(transfer).toContain('independently verified the composer contents');
    expect(transfer).toContain('requireConversation: destination == "chatgpt" && conversationId != nil');
    expect(transfer).toContain('requireConversation: true');
    expect(transfer).toContain('copyToClipboard(text)');
    expect(plist).toContain('Send Latest Response');
    expect(plist).toContain('Return Task Result');
    expect(app).toContain('Settings');
    expect(bridge).toContain('cursorPromptDialogContains');
    expect(transfer).not.toContain('addGlobalMonitorForEvents');
    expect(hotkeys).toContain('RegisterEventHotKey');
    expect(hotkeys).toContain('UserDefaults');
    expect(hotkeys).not.toContain('addGlobalMonitorForEvents');
    expect(plist).toContain('NSServices');
    expect(plist).toContain('Send to Cursor');
  });

  it('preserves drafts and verifies exact composer insertion in unit checks', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-composer-'));
    const binary = path.join(dir, 'composer-insertion-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/ComposerDraft.swift'),
        path.join(root, 'apps/macos/Tests/ComposerInsertionCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('composer-insertion-ok');
  });
});
