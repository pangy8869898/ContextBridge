/**
 * Composer insertion experiment.
 *
 * Adapted from AI Relay `src/content/composerInsertion.ts`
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
 * Modifications: the logger was removed so inserted text is not recorded.
 * `insertIntoChatGptComposer` refuses hosts other than chatgpt.com and
 * chat.openai.com before calling the donor function. The donor rules remain:
 * append, no keyboard events, no Send click. `ok: true` means the previous
 * draft is still a prefix and the composer equals that draft plus the full
 * inserted string. A 30-character sentinel is `partial` and `ok: false`.
 * It does not mean the person pressed Send.
 *
 * This file is an experiment. The Core does not import it.
 */

import {
  assessComposerTarget,
  assessInsertion,
  type ComposerClassification,
  type InsertionAssessment,
} from '@contextbridge/protocol';

export interface InsertionResult {
  ok: boolean;
  method?: 'value-setter' | 'paste-event' | 'exec-command';
  reason?: string;
  classification?: ComposerClassification;
  draftPreserved?: boolean;
  fullTextPresent?: boolean;
  insertionPosition?: InsertionAssessment['insertionPosition'];
}

function sentinelOf(text: string): string {
  return text.trim().slice(0, 30);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function currentTextOf(el: HTMLElement): string {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) return el.value;
  return el.textContent ?? '';
}

function placeCaretAtEnd(el: HTMLElement): void {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  selection.removeAllRanges();
  selection.addRange(range);
}

async function readSettled(el: HTMLElement): Promise<string> {
  await delay(150);
  return currentTextOf(el);
}

function resultFrom(
  draft: string,
  inserted: string,
  after: string,
  method: 'value-setter' | 'paste-event' | 'exec-command',
): InsertionResult {
  const assessment = assessInsertion(draft, inserted, after);
  const verified = assessment.classification === 'verified';
  const result: InsertionResult = {
    ok: verified,
    method,
    classification: assessment.classification,
    draftPreserved: assessment.draftPreserved,
    fullTextPresent: assessment.fullTextPresent,
    insertionPosition: assessment.insertionPosition,
  };
  if (!verified) {
    result.reason =
      'Insertion was not fully verified. A short match is not enough. Paste the text manually. Send was not pressed.';
  }
  return result;
}

function insertViaValueSetter(el: HTMLTextAreaElement | HTMLInputElement, text: string): void {
  const proto =
    el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  const existing = el.value.trim();
  const next = existing ? `${el.value}\n\n${text}` : text;
  if (setter) setter.call(el, next);
  else el.value = next;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function tryPasteEvent(el: HTMLElement, text: string): boolean {
  try {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    const event = new ClipboardEvent('paste', {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    });
    el.dispatchEvent(event);
    return true;
  } catch {
    return false;
  }
}

function tryExecCommand(text: string): boolean {
  try {
    return document.execCommand('insertText', false, text);
  } catch {
    return false;
  }
}

export async function insertTextIntoComposer(
  el: HTMLElement,
  text: string,
): Promise<InsertionResult> {
  const sentinel = sentinelOf(text);
  if (!sentinel) return { ok: false, reason: 'Nothing to insert.', classification: 'absent' };

  try {
    el.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
  } catch {
    // Not scrollable in the test environment.
  }

  const draft = currentTextOf(el);

  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    el.focus();
    insertViaValueSetter(el, text);
    return resultFrom(draft, text, await readSettled(el), 'value-setter');
  }

  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
    el.focus();
    placeCaretAtEnd(el);
    if (tryPasteEvent(el, text)) {
      const afterPaste = await readSettled(el);
      const pasted = assessInsertion(draft, text, afterPaste);
      if (pasted.classification !== 'absent') {
        return resultFrom(draft, text, afterPaste, 'paste-event');
      }
    }
    el.focus();
    placeCaretAtEnd(el);
    if (tryExecCommand(text)) {
      const afterCommand = await readSettled(el);
      const commanded = assessInsertion(draft, text, afterCommand);
      if (commanded.classification !== 'absent') {
        return resultFrom(draft, text, afterCommand, 'exec-command');
      }
    }
    try {
      const existing = (el.textContent ?? '').trim();
      const combined = existing ? `${el.textContent}\n\n${text}` : text;
      el.textContent = combined;
      el.dispatchEvent(
        new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }),
      );
      return resultFrom(draft, text, await readSettled(el), 'value-setter');
    } catch {
      // Direct write failed. The caller is told to paste.
    }
    return {
      ok: false,
      reason: 'The editor rejected all insertion methods.',
      classification: 'absent',
    };
  }

  return { ok: false, reason: 'Unsupported composer element.', classification: 'absent' };
}

export async function insertIntoChatGptComposer(
  tabUrl: string,
  sessionRef: string,
  el: HTMLElement,
  text: string,
  override = false,
): Promise<InsertionResult> {
  const decision = assessComposerTarget(sessionRef, tabUrl, override);
  if (!decision.ok) {
    return {
      ok: false,
      reason: `Refusing to insert (${decision.reason}).`,
      classification: 'absent',
    };
  }
  return insertTextIntoComposer(el, text);
}
