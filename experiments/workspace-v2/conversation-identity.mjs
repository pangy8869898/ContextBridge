/**
 * Original conversation-identity rules for the workspace study.
 * Window titles are rejected. Only documented URL or deep-link shapes count.
 */

const CHATGPT_HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);

export function conversationIdentity(input) {
  if (!input || typeof input !== 'object') {
    return { ok: false, reason: 'missing' };
  }
  if (input.windowTitle && !input.url && !input.deepLink) {
    return { ok: false, reason: 'window-title-is-not-an-identifier' };
  }
  if (input.deepLink) {
    return fromDeepLink(String(input.deepLink));
  }
  if (input.url) {
    return fromUrl(String(input.url));
  }
  return { ok: false, reason: 'no-supported-link' };
}

function fromDeepLink(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'invalid-link' };
  }
  if (url.protocol === 'codex:' && url.host === 'threads') {
    const id = url.pathname.replace(/^\//, '');
    if (!id || id === 'new' || id.includes('/')) {
      return { ok: false, reason: 'chatgpt-thread-missing' };
    }
    return { ok: true, client: 'chatgpt', id, source: 'codex-thread-link' };
  }
  if (url.protocol === 'claude:' && url.host === 'claude.ai') {
    return claudeChatId(url.pathname, 'claude-deep-link');
  }
  return { ok: false, reason: 'unsupported-deep-link' };
}

function fromUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'invalid-url' };
  }
  if (url.protocol !== 'https:') {
    return { ok: false, reason: 'https-required' };
  }
  if (CHATGPT_HOSTS.has(url.hostname)) {
    const match = url.pathname.match(/\/c\/([A-Za-z0-9-]+)/);
    if (!match) return { ok: false, reason: 'chatgpt-path-has-no-conversation-id' };
    return { ok: true, client: 'chatgpt', id: match[1], source: 'chatgpt-url' };
  }
  if (url.hostname === 'claude.ai') {
    return claudeChatId(url.pathname, 'claude-url');
  }
  if (url.hostname === 'grok.com') {
    const match = url.pathname.match(/\/(?:chat|c)\/([A-Za-z0-9-]+)/);
    if (!match) return { ok: false, reason: 'grok-path-has-no-conversation-id' };
    return { ok: true, client: 'grok', id: match[1], source: 'grok-url' };
  }
  return { ok: false, reason: 'unsupported-host' };
}

function claudeChatId(pathname, source) {
  const match = pathname.match(/^\/chat\/([0-9a-fA-F-]{36})$/);
  if (!match) return { ok: false, reason: 'claude-path-has-no-conversation-id' };
  return { ok: true, client: 'claude-desktop', id: match[1].toLowerCase(), source };
}
