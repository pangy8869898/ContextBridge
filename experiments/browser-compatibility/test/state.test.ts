import { readFileSync } from 'node:fs';

import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

import {
  extractChatGptStateMessages,
  extractDomMessages,
  manualPasteFallback,
  EXECUTION_WORLDS,
} from '../src/index.js';
import type { PageGlobal } from '../src/index.js';

describe('ChatGPT state fixture', () => {
  it('reads the fixture conversation without calling a network API', () => {
    const html = readFileSync(new URL('../fixtures/chatgpt-state.html', import.meta.url), 'utf8');
    const dom = new JSDOM(html, { url: 'https://chatgpt.com/c/state-example' });
    const result = extractChatGptStateMessages(
      dom.window as unknown as PageGlobal,
      dom.window.location.href,
    );
    expect(result.adapterId).toBe('chatgpt');
    expect(result.strategyId).toBe('chatgpt-state');
    expect(result.source).toBe('state');
    expect(result.pageUrl).toBe('https://chatgpt.com/c/state-example');
    expect(result.hitDepthLimit).toBe(false);
    expect(result.messages.map((message) => message.author)).toEqual(['You', 'ChatGPT']);
    expect(result.messages.map((message) => message.content)).toEqual([
      'Summarize this repository.',
      'The repo is now adapter-based and test-driven.',
    ]);
    expect(result.messages.map((message) => message.role)).toEqual(['user', 'assistant']);
  });

  it('keeps Chinese text, code, and message order from a state object', () => {
    const result = extractChatGptStateMessages(
      {
        __NEXT_DATA__: {
          mapping: {
            a: {
              message: {
                id: 'a',
                author: { role: 'user' },
                content: { parts: ['请解释这段代码'] },
              },
            },
            b: {
              message: {
                id: 'b',
                author: { role: 'assistant' },
                content: { parts: ['```ts\nconst 答案 = 1;\n```'] },
              },
            },
          },
        },
      },
      'https://chatgpt.com/c/unicode',
    );
    expect(result.pageUrl).toBe('https://chatgpt.com/c/unicode');
    expect(result.messages.map((message) => message.role)).toEqual(['user', 'assistant']);
    expect(result.messages[0]?.content).toBe('请解释这段代码');
    expect(result.messages[1]?.content).toContain('const 答案 = 1;');
  });

  it('reports the depth cap and omits a message buried past it', () => {
    let node: unknown = {
      message: { id: 'deep', author: { role: 'user' }, content: { parts: ['buried'] } },
    };
    for (let index = 0; index < 16; index += 1) node = { wrap: node };
    const result = extractChatGptStateMessages(
      { __NEXT_DATA__: node },
      'https://chatgpt.com/c/deep',
    );
    expect(result.hitDepthLimit).toBe(true);
    expect(result.messages).toEqual([]);
    expect(result.notice).toContain('depth 14');
  });
});

describe('DOM fallback', () => {
  it('keeps role and order from a synthetic page and says it is not server history', () => {
    const html = readFileSync(new URL('../fixtures/synthetic-dom.html', import.meta.url), 'utf8');
    const dom = new JSDOM(html, { url: 'https://chatgpt.com/c/synthetic' });
    const result = extractDomMessages(dom.window.document);
    expect(result.source).toBe('dom');
    expect(result.messages.map((message) => [message.role, message.content])).toEqual([
      ['user', 'First selected sentence.'],
      ['assistant', 'Second selected sentence.'],
    ]);
    expect(result.notice).toContain('not a full server history');
  });
});

describe('execution worlds', () => {
  it('keeps the Core token out of both worlds and requires MAIN for page globals', () => {
    expect(EXECUTION_WORLDS.ISOLATED.canReadPageGlobals).toBe(false);
    expect(EXECUTION_WORLDS.MAIN.canReadPageGlobals).toBe(true);
    expect(EXECUTION_WORLDS.ISOLATED.receivesCoreToken).toBe(false);
    expect(EXECUTION_WORLDS.MAIN.receivesCoreToken).toBe(false);
    expect(manualPasteFallback('hello').instruction).toContain('will not press Send');
  });
});
