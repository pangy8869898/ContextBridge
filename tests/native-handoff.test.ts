import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('native ChatGPT and Cursor handoff', () => {
  it('keeps transfers user-triggered and does not press Send', () => {
    const app = readFileSync(path.join(root, 'apps/macos/Sources/ContextBridgeApp.swift'), 'utf8');
    const transfer = readFileSync(path.join(root, 'apps/macos/Sources/TransferActions.swift'), 'utf8');
    const bridge = readFileSync(path.join(root, 'apps/macos/Sources/NativeBridge.swift'), 'utf8');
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
    expect(bridge).toContain('The intended ChatGPT conversation could not be verified.');
    expect(bridge).toContain('Send follow-up');
    expect(bridge).not.toContain('click()');
    expect(bridge).not.toContain('kAXPressAction');
    expect(transfer).toContain('Send was not pressed');
    expect(transfer).toContain('Create Chat was not pressed');
    expect(transfer).toContain('requireConversation: true');
    expect(plist).toContain('Send Latest Response');
    expect(plist).toContain('Return Task Result');
    expect(app).toContain('Settings');
    expect(bridge).toContain('waitUntilComposer');
    expect(bridge).toContain('Ready to dive in');
    expect(transfer).not.toContain('addGlobalMonitorForEvents');
    expect(hotkeys).toContain('RegisterEventHotKey');
    expect(hotkeys).toContain('UserDefaults');
    expect(hotkeys).not.toContain('addGlobalMonitorForEvents');
    expect(plist).toContain('NSServices');
    expect(plist).toContain('Send to Cursor');
  });
});
