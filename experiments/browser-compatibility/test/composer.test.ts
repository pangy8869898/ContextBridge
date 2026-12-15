// @vitest-environment jsdom
/**
 * Cases re-carried from AI Relay tests/unit/composerInsertion.test.ts
 * (Yaascine/AI-RELAY @ 11722376b57a875a9d365a3d89edfb167e439a6b), MIT.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { insertIntoChatGptComposer, insertTextIntoComposer } from '../src/index.js';

const originalExecCommand = document.execCommand?.bind(document);

afterEach(() => {
  if (originalExecCommand) document.execCommand = originalExecCommand;
  document.body.innerHTML = '';
});

describe('insertTextIntoComposer', () => {
  it('inserts into a textarea via the native value setter and fires input', async () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    let inputFired = false;
    textarea.addEventListener('input', () => {
      inputFired = true;
    });
    const result = await insertTextIntoComposer(textarea, 'Hello handoff');
    expect(result.ok).toBe(true);
    expect(result.method).toBe('value-setter');
    expect(textarea.value).toBe('Hello handoff');
    expect(inputFired).toBe(true);
  });

  it('appends to existing textarea content instead of destroying it', async () => {
    const textarea = document.createElement('textarea');
    textarea.value = 'my draft';
    document.body.appendChild(textarea);
    await insertTextIntoComposer(textarea, 'the handoff');
    expect(textarea.value).toBe('my draft\n\nthe handoff');
  });

  it('uses execCommand for contenteditable when the paste event is unavailable', async () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    document.body.appendChild(editor);
    document.execCommand = ((_command: string, _ui?: boolean, value?: string) => {
      editor.textContent = (editor.textContent ?? '') + (value ?? '');
      return true;
    }) as typeof document.execCommand;
    const result = await insertTextIntoComposer(editor, 'Inserted via command');
    expect(result.ok).toBe(true);
    expect(result.method).toBe('exec-command');
    expect(editor.textContent).toContain('Inserted via command');
  });

  it('falls back to a direct DOM write when everything else fails', async () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    editor.textContent = 'existing text';
    document.body.appendChild(editor);
    document.execCommand = (() => false) as typeof document.execCommand;
    const result = await insertTextIntoComposer(editor, 'fallback body');
    expect(result.ok).toBe(true);
    expect(editor.textContent).toContain('existing text');
    expect(editor.textContent).toContain('fallback body');
  });

  it('reports failure honestly for unsupported elements', async () => {
    const div = document.createElement('div');
    document.body.appendChild(div);
    const result = await insertTextIntoComposer(div, 'text');
    expect(result.ok).toBe(false);
    expect(result.reason).toContain('Unsupported');
  });

  it('rejects empty insertions', async () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    const result = await insertTextIntoComposer(textarea, '   ');
    expect(result.ok).toBe(false);
  });

  it('never dispatches keyboard events', async () => {
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    let keyEvents = 0;
    for (const type of ['keydown', 'keypress', 'keyup']) {
      textarea.addEventListener(type, () => {
        keyEvents += 1;
      });
      document.addEventListener(type, () => {
        keyEvents += 1;
      });
    }
    await insertTextIntoComposer(textarea, 'safe text');
    expect(keyEvents).toBe(0);
  });

  it('does not insert into a non-ChatGPT host', async () => {
    const textarea = document.createElement('textarea');
    textarea.value = 'draft';
    document.body.appendChild(textarea);
    const result = await insertIntoChatGptComposer(
      'https://example.com/c/1',
      'https://chatgpt.com/c/1',
      textarea,
      'should not land',
    );
    expect(result.ok).toBe(false);
    expect(textarea.value).toBe('draft');
  });

  it('does not treat a 30-character sentinel as a full verification', async () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    document.body.appendChild(editor);
    const inserted = 'abcdefghijklmnopqrstuvwxyz0123456789 tail that must remain';
    document.execCommand = ((_command: string, _ui?: boolean, value?: string) => {
      editor.textContent = (value ?? '').slice(0, 30);
      return true;
    }) as typeof document.execCommand;
    const result = await insertTextIntoComposer(editor, inserted);
    expect(result.ok).toBe(false);
    expect(result.classification).toBe('partial');
    expect(result.fullTextPresent).toBe(false);
  });

  it('verifies a matching conversation only when the draft and the full text remain', async () => {
    const textarea = document.createElement('textarea');
    textarea.value = '保留草稿';
    document.body.appendChild(textarea);
    const session = 'https://chatgpt.com/c/state-example';
    const inserted = '函数 parse(source: string) { return source; }';
    const result = await insertIntoChatGptComposer(session, session, textarea, inserted);
    expect(result.ok).toBe(true);
    expect(result.classification).toBe('verified');
    expect(result.draftPreserved).toBe(true);
    expect(textarea.value).toBe(`保留草稿\n\n${inserted}`);
    const other = await insertIntoChatGptComposer(
      'https://chatgpt.com/c/other',
      session,
      textarea,
      'more',
    );
    expect(other.ok).toBe(false);
    expect(textarea.value).toBe(`保留草稿\n\n${inserted}`);
  });
});
