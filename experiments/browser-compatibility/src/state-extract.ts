/**
 * ChatGPT in-page state walk.
 *
 * Adapted from ChatArchive (Weiykong/ChatArchive @ 23e30fc28bbd32607cecf19592f226f62bd099c5):
 * `normalizeWhitespace`, `collectStatePayloads`, `walkStateObjects`, and
 * `flattenStateText` in `src/content/utils.js`, and `extractChatGptStateMessages`
 * in `src/content/platforms.js`.
 *
 * Copyright (c) 2026 Weiyuan Kong
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Modifications: ES module. Cookie reading is not ported. `document` is taken
 * from the page global when present. The depth cap of 14 is unchanged, and a
 * hit is reported on `hitDepthLimit` instead of being silent. Role is kept
 * beside the donor author label. This module does not call the network.
 *
 * This file is an experiment. The Core does not import it.
 */

export interface PageGlobal {
  document?: Document;
  [key: string]: unknown;
}

export interface StatePayload {
  source: string;
  value: unknown;
}

export interface WalkReport {
  hitDepthLimit: boolean;
}

export interface ExtractedStateMessage {
  author: 'You' | 'ChatGPT';
  role: 'user' | 'assistant';
  content: string;
  strategy: 'chatgpt-state';
  sourceMessageId: string;
}

export interface StateExtraction {
  adapterId: 'chatgpt';
  strategyId: 'chatgpt-state';
  source: 'state';
  pageUrl: string;
  title: string;
  messages: ExtractedStateMessage[];
  hitDepthLimit: boolean;
  /** Present when the walk stopped early. Confirm only the messages listed. */
  notice: string | null;
}

const STATE_KEYS = [
  '__NEXT_DATA__',
  '__NEXT_ROUTER_DATA__',
  '__INITIAL_STATE__',
  '__PRELOADED_STATE__',
  '__APOLLO_STATE__',
  '__DATA__',
  '__STATE__',
];

export function normalizeWhitespace(text: string | null | undefined): string {
  return (text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function parseJsonSafely(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function collectStatePayloads(globalObject: PageGlobal): StatePayload[] {
  const payloads: StatePayload[] = [];
  for (const key of STATE_KEYS) {
    const value = globalObject[key];
    if (value && typeof value === 'object') payloads.push({ source: `window.${key}`, value });
  }
  const documentObject = globalObject.document;
  if (!documentObject) return payloads;
  Array.from(documentObject.querySelectorAll('script')).forEach((script, index) => {
    const text = script.textContent?.trim();
    if (!text) return;
    if (script.type === 'application/json' || script.id === '__NEXT_DATA__') {
      const parsed = parseJsonSafely(text);
      if (parsed && typeof parsed === 'object') {
        payloads.push({
          source: script.id ? `script#${script.id}` : `script[${index}]`,
          value: parsed,
        });
      }
    }
  });
  return payloads;
}

export function walkStateObjects(
  root: unknown,
  visitor: (node: object) => void,
  state: { seen: WeakSet<object>; depth: number } = { seen: new WeakSet(), depth: 0 },
  report: WalkReport = { hitDepthLimit: false },
): WalkReport {
  if (!root || typeof root !== 'object') return report;
  if (state.seen.has(root)) return report;
  if (state.depth > 14) {
    report.hitDepthLimit = true;
    return report;
  }
  state.seen.add(root);
  visitor(root);
  const next = { seen: state.seen, depth: state.depth + 1 };
  if (Array.isArray(root)) {
    for (const item of root) walkStateObjects(item, visitor, next, report);
    return report;
  }
  for (const value of Object.values(root)) walkStateObjects(value, visitor, next, report);
  return report;
}

export function flattenStateText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => flattenStateText(item))
      .filter(Boolean)
      .join('\n\n');
  }
  if (!value || typeof value !== 'object') return '';
  const preferredKeys = [
    'text',
    'parts',
    'content',
    'message',
    'body',
    'value',
    'description',
    'caption',
  ];
  const record = value as Record<string, unknown>;
  for (const key of preferredKeys) {
    if (key in record) {
      const text = flattenStateText(record[key]);
      if (text) return text;
    }
  }
  return '';
}

export function extractChatGptStateMessages(
  globalObject: PageGlobal,
  pageUrl: string,
): StateExtraction {
  const messages: ExtractedStateMessage[] = [];
  const seen = new Set<string>();
  let title = '';
  let hitDepthLimit = false;

  for (const payload of collectStatePayloads(globalObject)) {
    const value = payload.value as {
      props?: {
        pageProps?: {
          serverResponse?: { data?: { title?: unknown } };
          gizmo?: { gizmo?: { display_name?: unknown } };
        };
      };
    };
    const possibleTitle =
      value?.props?.pageProps?.serverResponse?.data?.title ||
      value?.props?.pageProps?.gizmo?.gizmo?.display_name;
    if (typeof possibleTitle === 'string' && !title) title = normalizeWhitespace(possibleTitle);

    const report = walkStateObjects(payload.value, (node) => {
      const record = node as {
        title?: unknown;
        id?: unknown;
        create_time?: unknown;
        message?: unknown;
        author?: { role?: unknown };
        role?: unknown;
        content?: unknown;
        parts?: unknown;
        message_id?: unknown;
      };
      if (
        !title &&
        typeof record.title === 'string' &&
        record.title.length > 2 &&
        record.id &&
        record.create_time
      ) {
        title = normalizeWhitespace(record.title);
      }
      const message =
        record.message && typeof record.message === 'object'
          ? (record.message as typeof record)
          : record;
      const rawRole =
        (message.author && typeof message.author === 'object' ? message.author.role : undefined) ??
        message.role;
      const role = rawRole === 'user' || rawRole === 'assistant' ? rawRole : '';
      if (role !== 'user' && role !== 'assistant') return;
      const content = normalizeWhitespace(
        flattenStateText(message.content) ||
          flattenStateText(message.parts) ||
          flattenStateText(message),
      );
      if (!content) return;
      const sourceMessageId =
        typeof message.id === 'string'
          ? message.id
          : typeof message.message_id === 'string'
            ? message.message_id
            : '';
      const uniqueKey = `${sourceMessageId || role}:${content.slice(0, 160)}`;
      if (seen.has(uniqueKey)) return;
      seen.add(uniqueKey);
      messages.push({
        author: role === 'assistant' ? 'ChatGPT' : 'You',
        role,
        content,
        strategy: 'chatgpt-state',
        sourceMessageId,
      });
    });
    if (report.hitDepthLimit) hitDepthLimit = true;
  }

  return {
    adapterId: 'chatgpt',
    strategyId: 'chatgpt-state',
    source: 'state',
    pageUrl,
    title,
    messages,
    hitDepthLimit,
    notice: hitDepthLimit
      ? 'The state walk stopped at depth 14. Only the messages listed here can be selected.'
      : null,
  };
}
