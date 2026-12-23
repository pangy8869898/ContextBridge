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
    const latest = readFileSync(path.join(root, 'apps/macos/Sources/LatestResponse.swift'), 'utf8');
    const support = readFileSync(path.join(root, 'apps/macos/Sources/AXSupport.swift'), 'utf8');
    const draft = readFileSync(path.join(root, 'apps/macos/Sources/ComposerDraft.swift'), 'utf8');
    const view = readFileSync(path.join(root, 'apps/macos/Sources/TransferView.swift'), 'utf8');
    const product = readFileSync(path.join(root, 'apps/macos/Sources/ProductRoot.swift'), 'utf8');
    const orchestration = readFileSync(path.join(root, 'apps/macos/Sources/NativeOrchestration.swift'), 'utf8');
    const folders = readFileSync(path.join(root, 'apps/macos/Sources/FolderAssociation.swift'), 'utf8');
    const settings = readFileSync(path.join(root, 'apps/macos/Sources/ProductSettings.swift'), 'utf8');
    const status = readFileSync(path.join(root, 'apps/macos/Sources/ProductStatus.swift'), 'utf8');
    const accounts = readFileSync(path.join(root, 'apps/macos/Sources/AccountsView.swift'), 'utf8');
    const onboarding = readFileSync(path.join(root, 'apps/macos/Sources/OnboardingView.swift'), 'utf8');
    const capabilities = readFileSync(path.join(root, 'apps/macos/Sources/ProviderCapability.swift'), 'utf8');
    const sessions = readFileSync(path.join(root, 'apps/macos/Sources/AccountSession.swift'), 'utf8');
    const plist = readFileSync(path.join(root, 'apps/macos/Info.plist'), 'utf8');
    const version = readFileSync(path.join(root, 'apps/macos/Sources/AppVersion.swift'), 'utf8');
    expect(app).toContain('TransferRoot()');
    const hotkeys = readFileSync(path.join(root, 'apps/macos/Sources/HotKeyCenter.swift'), 'utf8');
    expect(app).toContain('MenuBarExtra');
    expect(app).toContain('sendToCursor');
    expect(app).toContain('Return to ChatGPT');
    expect(app).toContain('Current Project');
    expect(app).toContain('Recent Tasks');
    expect(app).toContain('Switch Project');
    expect(app).toContain('Open ContextBridge');
    expect(app).toContain('Quit');
    expect(app).toContain('.accessory');
    expect(app).toContain('detectPermissions');
    expect(app).toContain('compatible()');
    expect(view).toContain('ProductRoot()');
    expect(product).toContain('Send to Cursor');
    expect(product).toContain('Return to ChatGPT');
    expect(product).toContain('Open ChatGPT');
    expect(product).toContain('Open Cursor');
    expect(product).toContain('Connect applications');
    expect(product).toContain('New Project');
    expect(product).toContain('buttonStyle(.borderless)');
    expect(orchestration).toContain('name:');
    expect(orchestration).toContain('Cursor publishes no Agent conversation id');
    expect(orchestration).toContain('does not press Create project');
    expect(orchestration).toContain('Add new project');
    expect(orchestration).toContain('beginChatGPTProjectCreate');
    expect(orchestration).toContain('pressExactChatGPTProject');
    expect(product).toContain('Open ChatGPT Create project');
    expect(product).toContain('Choose Cursor folder');
    expect(version).toContain('v0.1.0-alpha.8');
    expect(app).toContain('AppVersion.windowTitle');
    expect(settings).toContain('About');
    expect(plist).toContain('v0.1.0-alpha.8');
    expect(plist).toContain('<string>8</string>');
    expect(product).toContain('Continue working');
    expect(product).toContain('Choose your AI');
    expect(product).toContain('Automatic drafts');
    expect(product).toContain('Manual capture');
    expect(plist).toContain('ContextBridgeDisplayVersion');
    expect(orchestration).toContain('folderLabel');
    expect(orchestration).toContain('directoryURL');
    expect(folders).toContain('pickerStart');
    expect(folders).toContain('homeDirectoryForCurrentUser');
    expect(product).toContain('folderLabel');
    expect(settings).toContain('Desktop folder access');
    expect(app).toContain('refreshAccessibilityTrust');
    expect(app).toContain('applicationDidBecomeActive');
    expect(app).toContain('func switchProject');
    expect(app).toContain('restoreNativeEnvironmentsOnLaunchIfNeeded');
    expect(app).toContain('didRestoreNativeOnLaunch');
    expect(app).toContain('AppVersion.isMainWindowTitle');
    expect(app).toContain('orderFrontRegardless');
    expect(app).toContain('other.title == "Settings"');
    expect(app).toContain('Save typed text as draft');
    const capture = app.slice(app.indexOf('struct CapturePane'));
    expect(capture.indexOf('Save typed text as draft')).toBeLessThan(capture.indexOf('TextEditor(text: $model.captureText)'));
    expect(product).toContain('Activity');
    expect(product).toContain('Connections');
    expect(product).toContain('Development');
    expect(product).toContain('Conversation not verified');
    expect(product).toContain('Delivery was not verified');
    expect(product).toContain('Name stored');
    expect(product).toContain('Project not linked');
    expect(product).toContain('.disabled(!model.canTransfer)');
    expect(app).toContain('var canTransfer');
    expect(app).toContain('Connections');
    expect(app).toContain('verifyConnection');
    expect(app).toContain('refreshAccountSessions');
    expect(app).toContain('observeProviderLaunches');
    expect(app).not.toContain('Accessibility is not trusted for this ContextBridge copy');
    expect(product).not.toContain('Grok');
    expect(accounts).toContain('Open Native Application');
    expect(accounts).toContain('Verify Connection');
    expect(accounts).toContain('Local MCP');
    expect(accounts).toContain('Manage Permissions');
    expect(accounts).toContain('Connections');
    expect(accounts).toContain('Account session');
    expect(accounts).toContain('A running application is not a signed-in account');
    expect(accounts).toContain('model.notice');
    expect(accounts).toContain('Technical details');
    expect(accounts).not.toContain('Connect Account');
    expect(accounts).not.toContain('Account authentication');
    expect(capabilities).toContain('nativeControlStatus(');
    expect(capabilities).toContain('Name stored');
    expect(capabilities).toContain('Retrieval verified');
    expect(capabilities).not.toContain('accountAuthentication: "Unavailable"');
    expect(capabilities).not.toContain('if handshakeRecorded { return "Connected" }');
    expect(sessions).toContain('application_menu_log_out');
    expect(sessions).toContain('Apple');
    expect(sessions).not.toContain('cookies');
    expect(capabilities).toContain('Grok');
    expect(onboarding).toContain('Welcome to ContextBridge');
    expect(onboarding).toContain('Connect existing AI accounts or native applications');
    expect(onboarding).toContain('Create the first project');
    expect(capabilities).not.toContain('Connect Account');
    expect(settings).toContain('Keyboard Shortcuts');
    expect(settings).toContain('Permissions');
    expect(settings).toContain('Privacy');
    expect(settings).toContain('About');
    expect(settings).toContain('Advanced');
    expect(settings).toContain('Paused workspace experiments');
    expect(status).toContain('Available');
    expect(status).toContain('Permission required');
    expect(status).toContain('Setup required');
    expect(accounts).toContain('A running application is not a signed-in account');
    expect(bridge).toContain('preferredBundles');
    expect(bridge).toContain('com.openai.codex');
    expect(bridge).toContain('for bundleId in bundleIds');
    expect(bridge).toContain('components.scheme = "cursor"');
    expect(bridge).toContain('anysphere.cursor-deeplink');
    expect(bridge).toContain('Create chat with prompt');
    expect(bridge).toContain('ComposerInsertion.insert');
    expect(bridge).toContain('LatestResponse.capture');
    expect(latest).toContain('Copy message');
    expect(latest).toContain('observedConversationId');
    expect(latest).toContain('conversationNeedles');
    expect(latest).toContain('matchesConversation');
    expect(transfer).toContain('content_fallback');
    expect(transfer).toContain('task.conversationId ?? self.linkedBinding("chatgpt")?.externalRef');
    expect(transfer).toContain('recordResultReturned');
    expect(latest).toContain('Chat transcript');
    expect(latest).toContain('ChatGPT said:');
    expect(latest).not.toContain('title == "Send"');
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
    expect(insertion).toContain('AXSupport.deadline');
    expect(support).toContain('messagingTimeout');
    expect(support).toContain('Task.isCancelled');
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
    expect(transfer).toContain('LatestResponse.conversationContains');
    expect(transfer).toContain('saveHandoffResult');
    expect(transfer).toContain('copyToClipboard(text)');
    expect(plist).toContain('Return to ChatGPT');
    expect(plist).toContain('LSUIElement');
    expect(plist).toContain('LSMultipleInstancesProhibited');
    expect(plist).toContain('dev.contextbridge.macos');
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

  it('treats content matching as a fallback that needs more than a shared first line', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-conversation-'));
    const binary = path.join(dir, 'conversation-match-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-framework',
        'AppKit',
        '-framework',
        'ApplicationServices',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/ComposerDraft.swift'),
        path.join(root, 'apps/macos/Sources/AXSupport.swift'),
        path.join(root, 'apps/macos/Sources/ComposerInsertion.swift'),
        path.join(root, 'apps/macos/Sources/ConversationIdentity.swift'),
        path.join(root, 'apps/macos/Sources/LatestResponse.swift'),
        path.join(root, 'apps/macos/Tests/ConversationMatchCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('conversation-match-ok');
  });

  it('labels a Cursor folder with its parent and starts the picker from a real directory', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-folder-'));
    const binary = path.join(dir, 'folder-association-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/FolderAssociation.swift'),
        path.join(root, 'apps/macos/Tests/FolderAssociationCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('folder-association-ok');
  });

  it('keeps one application version for the window title, About, and bundle metadata', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-version-'));
    const binary = path.join(dir, 'app-version-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/AppVersion.swift'),
        path.join(root, 'apps/macos/Tests/AppVersionCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('app-version-ok');
  });

  it('keeps account authentication separate from native application detection', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-provider-'));
    const binary = path.join(dir, 'provider-capability-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-framework',
        'AppKit',
        '-framework',
        'ApplicationServices',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/AccountSession.swift'),
        path.join(root, 'apps/macos/Sources/ProviderCapability.swift'),
        path.join(root, 'apps/macos/Tests/ProviderCapabilityCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('provider-capability-ok');
  });

  it('never reports a signed-in account session without a reliable native indicator', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'contextbridge-session-'));
    const binary = path.join(dir, 'account-session-check');
    execFileSync(
      'swiftc',
      [
        '-O',
        '-parse-as-library',
        '-framework',
        'AppKit',
        '-framework',
        'ApplicationServices',
        '-o',
        binary,
        path.join(root, 'apps/macos/Sources/AccountSession.swift'),
        path.join(root, 'apps/macos/Tests/AccountSessionCheck.swift'),
      ],
      { timeout: 60_000 },
    );
    expect(execFileSync(binary, { encoding: 'utf8', timeout: 10_000 }).trim()).toBe('account-session-ok');
  });
});
