import { describe, expect, it } from 'vitest';

import { assessComposerTarget, assessInsertion, classifyComposerText } from '../src/index.js';

describe('composer checks', () => {
  it('distinguishes a full insert from a sentinel-only partial', () => {
    const inserted = 'abcdefghijklmnopqrstuvwxyz0123456789 tail';
    expect(classifyComposerText(`draft\n\n${inserted}`, inserted)).toBe('verified');
    expect(classifyComposerText(inserted.slice(0, 30), inserted)).toBe('partial');
    expect(classifyComposerText('unrelated', inserted)).toBe('absent');
  });

  it('requires the draft prefix and the append position for a full verification', () => {
    const draft = 'keep this draft';
    const inserted = 'abcdefghijklmnopqrstuvwxyz0123456789 tail';
    expect(assessInsertion(draft, inserted, `${draft}\n\n${inserted}`)).toMatchObject({
      classification: 'verified',
      draftPreserved: true,
      fullTextPresent: true,
      insertionPosition: 'end',
    });
    expect(assessInsertion(draft, inserted, inserted.slice(0, 30))).toMatchObject({
      classification: 'partial',
      draftPreserved: false,
      insertionPosition: 'elsewhere',
    });
    expect(assessInsertion(draft, inserted, inserted)).toMatchObject({
      classification: 'partial',
      draftPreserved: false,
      fullTextPresent: true,
    });
    expect(assessInsertion(draft, inserted, `${inserted}\n\n${draft}`)).toMatchObject({
      classification: 'partial',
      insertionPosition: 'elsewhere',
    });
  });

  it('refuses a non-ChatGPT host and a different session unless override is set', () => {
    const session = 'https://chatgpt.com/c/state-example';
    expect(assessComposerTarget(session, 'https://example.com/c/state-example', false).ok).toBe(
      false,
    );
    expect(assessComposerTarget(session, 'https://chatgpt.com/c/other', false)).toEqual({
      ok: false,
      reason: 'session',
    });
    expect(assessComposerTarget(session, 'https://chatgpt.com/c/other', true)).toMatchObject({
      ok: true,
      overrideUsed: true,
    });
    expect(assessComposerTarget(session, session, false)).toMatchObject({
      ok: true,
      overrideUsed: false,
    });
  });
});
