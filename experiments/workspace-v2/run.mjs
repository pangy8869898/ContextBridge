import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { captureCompletedTurn, dedupeKey } from './completed-message.mjs';
import { conversationIdentity } from './conversation-identity.mjs';
import { defaultLayout, loadLayout, saveLayout } from './layout-store.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const results = [];

function record(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${detail}`);
}

async function probeHeaders(url) {
  const response = await fetch(url, { method: 'GET', redirect: 'follow' });
  const frame = response.headers.get('x-frame-options');
  const csp = response.headers.get('content-security-policy') ?? '';
  const ancestors = /frame-ancestors ([^;]+)/i.exec(csp)?.[1] ?? '';
  return { status: response.status, frame, ancestors };
}

const chatgptHeaders = await probeHeaders('https://chatgpt.com/');
record(
  'chatgpt-frame-block',
  Boolean(chatgptHeaders.frame) || /'self'|none/i.test(chatgptHeaders.ancestors),
  `status=${chatgptHeaders.status} x-frame-options=${chatgptHeaders.frame} frame-ancestors=${chatgptHeaders.ancestors}`,
);

const grokHeaders = await probeHeaders('https://grok.com/');
record(
  'grok-frame-block',
  (grokHeaders.frame ?? '').toUpperCase() === 'DENY' || !/contextbridge/i.test(grokHeaders.ancestors),
  `status=${grokHeaders.status} x-frame-options=${grokHeaders.frame} frame-ancestors=${grokHeaders.ancestors}`,
);

const titleOnly = conversationIdentity({ windowTitle: 'Project notes' });
record('reject-window-title', titleOnly.ok === false, titleOnly.reason);

const chatgptUrl = conversationIdentity({ url: 'https://chatgpt.com/c/abc-123' });
record('chatgpt-url-id', chatgptUrl.ok === true && chatgptUrl.id === 'abc-123', JSON.stringify(chatgptUrl));

const grokUrl = conversationIdentity({ url: 'https://grok.com/chat/xyz-9' });
record('grok-url-id', grokUrl.ok === true && grokUrl.id === 'xyz-9', JSON.stringify(grokUrl));

const claudeLink = conversationIdentity({
  deepLink: 'claude://claude.ai/chat/123e4567-e89b-12d3-a456-426614174000',
});
record('claude-deeplink-id', claudeLink.ok === true, JSON.stringify(claudeLink));

const streaming = captureCompletedTurn({
  role: 'assistant',
  text: 'partial',
  streaming: true,
  authorized: true,
  conversationId: 'abc-123',
});
record('ignore-streaming', streaming.stored === false, streaming.reason);

const complete = captureCompletedTurn({
  role: 'assistant',
  text: 'finished answer',
  streaming: false,
  authorized: true,
  conversationId: 'abc-123',
});
record('store-completed-draft', complete.stored === true && complete.status === 'draft', complete.text);

const unauthorized = captureCompletedTurn({
  role: 'user',
  text: 'hello',
  authorized: false,
  conversationId: 'abc-123',
});
record('refuse-unauthorized', unauthorized.stored === false, unauthorized.reason);

record(
  'dedupe-key-stable',
  dedupeKey('p', 'chatgpt', 'user', 'hello') === dedupeKey('p', 'chatgpt', 'user', 'hello'),
  'same project/client/role/text',
);

const dir = mkdtempSync(path.join(tmpdir(), 'cb-workspace-v2-'));
const layoutFile = path.join(dir, 'layout.json');
const layout = defaultLayout();
layout.bindings.chatgpt = 'codex://threads/abc';
saveLayout(layoutFile, layout);
const restored = loadLayout(layoutFile);
record(
  'persist-layout',
  restored.enabled.join(',') === 'chatgpt,cursor,grok' && restored.bindings.chatgpt === 'codex://threads/abc',
  restored.enabled.join(','),
);

const nativeBin = path.join(dir, 'native-orchestration');
execFileSync('swiftc', ['-O', '-o', nativeBin, path.join(root, 'native-orchestration.swift'), '-framework', 'AppKit'], {
  timeout: 60_000,
});
const nativeOut = execFileSync(nativeBin, { encoding: 'utf8', timeout: 10_000 });
record('native-orchestration', nativeOut.includes('embed-native-window=unsupported'), nativeOut.trim().replaceAll('\n', ' | '));

const webBin = path.join(dir, 'wkwebview-load');
execFileSync(
  'swiftc',
  ['-O', '-o', webBin, path.join(root, 'wkwebview-load.swift'), '-framework', 'AppKit', '-framework', 'WebKit'],
  { timeout: 60_000 },
);
let webOut = '';
try {
  webOut = execFileSync(webBin, { encoding: 'utf8', timeout: 45_000 });
} catch (error) {
  webOut = String(error.stdout ?? error.message);
}
record(
  'wkwebview-official-pages',
  webOut.includes('chatgpt loaded') && webOut.includes('grok loaded') && webOut.includes('cookies-read=no'),
  webOut.trim().replaceAll('\n', ' | '),
);

writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2));
const failed = results.filter((item) => !item.ok);
if (failed.length > 0) {
  console.error(`workspace-v2 experiments failed: ${failed.map((item) => item.name).join(', ')}`);
  process.exit(1);
}
console.log('workspace-v2-ok');
