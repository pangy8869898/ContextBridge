/**
 * Message selection.
 *
 * Adapted from AI Relay `src/core/handoff/scope.ts`
 * (Yaascine/AI-RELAY @ 11722376b57a875a9d365a3d89edfb167e439a6b).
 *
 * Copyright (c) 2026 AI Relay contributors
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
 * Modifications: the `smart` scope and `smartSelect` are removed. Inputs are
 * ContextBridge message rows. `codeOnly` treats a fenced block or a non-empty
 * `codeBlocks` array as code, and still applies the donor keyword test.
 * An empty `custom` selection still falls back to the last 10 messages, which
 * is the donor behavior. Packet creation in the Core does not use that
 * fallback: an explicit message list is stored as given, and an empty list is
 * rejected. Callers that use `custom` must show the resolved list before confirm.
 * The keyword test can miss code and can match a sentence that only mentions
 * a keyword such as `git`.
 */

export const SELECTION_SCOPES = [
  'all',
  'last5',
  'last10',
  'last20',
  'userOnly',
  'codeOnly',
  'custom',
] as const;

export type SelectionScope = (typeof SELECTION_SCOPES)[number];

export interface ScopeMessage {
  id: string;
  role: 'user' | 'assistant' | 'unknown' | 'system';
  text: string;
  codeBlocks?: readonly { code: string }[];
}

export interface SelectionOptions {
  scope: SelectionScope;
  selectedMessageIds?: readonly string[];
}

const TECHNICAL_HINT = /\b(error|exception|traceback|stack trace|command|npm|pip|git|terminal)\b/i;
const FENCE = /```[\s\S]*?```/;

function lastN(messages: readonly ScopeMessage[], count: number): ScopeMessage[] {
  return messages.slice(-count);
}

function hasCode(message: ScopeMessage): boolean {
  return (
    (message.codeBlocks?.length ?? 0) > 0 ||
    FENCE.test(message.text) ||
    TECHNICAL_HINT.test(message.text)
  );
}

export function selectMessages(
  messages: readonly ScopeMessage[],
  options: SelectionOptions,
): ScopeMessage[] {
  switch (options.scope) {
    case 'all':
      return [...messages];
    case 'last5':
      return lastN(messages, 5);
    case 'last10':
      return lastN(messages, 10);
    case 'last20':
      return lastN(messages, 20);
    case 'userOnly':
      return messages.filter((message) => message.role === 'user');
    case 'codeOnly':
      return messages.filter((message) => hasCode(message));
    case 'custom': {
      const ids = new Set(options.selectedMessageIds ?? []);
      const picked = messages.filter((message) => ids.has(message.id));
      return picked.length > 0 ? picked : lastN(messages, 10);
    }
    default: {
      const exhaustive: never = options.scope;
      throw new Error(`Unknown selection scope: ${String(exhaustive)}`);
    }
  }
}
