import { describe, expect, it } from 'vitest';

import { selectMessages, type ScopeMessage, type SelectionScope } from '../src/index.js';

function message(id: number, role: ScopeMessage['role'], text: string, code = false): ScopeMessage {
  return {
    id: `m-${id}`,
    role,
    text,
    ...(code ? { codeBlocks: [{ code: 'x' }] } : {}),
  };
}

const many = Array.from({ length: 30 }, (_, index) =>
  message(index, index % 2 === 0 ? 'user' : 'assistant', `message number ${index}`, index === 4),
);

describe('selectMessages', () => {
  it('returns everything for scope=all', () => {
    expect(selectMessages(many, { scope: 'all' })).toHaveLength(30);
  });

  it.each([
    ['last5', 5],
    ['last10', 10],
    ['last20', 20],
  ] as const)('returns the last N for %s', (scope: SelectionScope, count) => {
    const picked = selectMessages(many, { scope });
    expect(picked).toHaveLength(count);
    expect(picked[picked.length - 1]?.id).toBe('m-29');
  });

  it('filters user-only messages', () => {
    const picked = selectMessages(many, { scope: 'userOnly' });
    expect(picked.every((item) => item.role === 'user')).toBe(true);
    expect(picked).toHaveLength(15);
  });

  it('keeps code and error messages for codeOnly', () => {
    const messages = [
      message(0, 'user', 'plain words'),
      message(1, 'assistant', 'has code', true),
      message(2, 'user', 'the build failed with an error trace'),
    ];
    expect(selectMessages(messages, { scope: 'codeOnly' }).map((item) => item.id)).toEqual([
      'm-1',
      'm-2',
    ]);
  });

  it('honours explicit ids for custom scope', () => {
    const picked = selectMessages(many, { scope: 'custom', selectedMessageIds: ['m-3', 'm-7'] });
    expect(picked.map((item) => item.id)).toEqual(['m-3', 'm-7']);
  });

  it('falls back to last 10 when custom selection is empty', () => {
    expect(selectMessages(many, { scope: 'custom', selectedMessageIds: [] })).toHaveLength(10);
  });
});
