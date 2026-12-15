/**
 * String checks for a composer. They do not touch the DOM and they do not
 * press Send. The browser experiment performs insertion; the Core records
 * whichever of these results the caller reports.
 */
export function composerSentinel(text: string): string {
  return text.trim().slice(0, 30);
}

export type ComposerClassification = 'verified' | 'partial' | 'absent';

/**
 * `verified` means the composer contains the full inserted string.
 * `partial` means it contains the sentinel (the first 30 trimmed characters)
 * and does not contain the full string.
 * `absent` means the sentinel is missing.
 * None of these means the person pressed Send.
 */
export function classifyComposerText(
  composerText: string,
  inserted: string,
): ComposerClassification {
  if (inserted.length > 0 && composerText.includes(inserted)) return 'verified';
  const sentinel = composerSentinel(inserted);
  if (sentinel.length > 0 && composerText.includes(sentinel)) return 'partial';
  return 'absent';
}

export interface InsertionAssessment {
  classification: ComposerClassification;
  draftPreserved: boolean;
  fullTextPresent: boolean;
  /** `end` is the append position. A sentinel match in some other place is `elsewhere`. */
  insertionPosition: 'end' | 'elsewhere' | 'missing';
}

/**
 * Full verification requires the previous draft as a prefix and the complete
 * inserted string immediately after it (`draft + "\\n\\n" + inserted` when a
 * draft exists). A 30-character sentinel is only `partial`.
 */
export function assessInsertion(
  draftBefore: string,
  inserted: string,
  composerAfter: string,
): InsertionAssessment {
  const expected = draftBefore.length > 0 ? `${draftBefore}\n\n${inserted}` : inserted;
  const draftPreserved = draftBefore.length === 0 || composerAfter.startsWith(draftBefore);
  const fullTextPresent = inserted.length > 0 && composerAfter.includes(inserted);
  const atEnd = inserted.length > 0 && composerAfter === expected;
  const sentinel = composerSentinel(inserted);
  const sentinelPresent = sentinel.length > 0 && composerAfter.includes(sentinel);
  let insertionPosition: InsertionAssessment['insertionPosition'] = 'missing';
  if (atEnd) insertionPosition = 'end';
  else if (sentinelPresent) insertionPosition = 'elsewhere';
  if (atEnd && draftPreserved && inserted.trim().length > 0) {
    return {
      classification: 'verified',
      draftPreserved: true,
      fullTextPresent: true,
      insertionPosition: 'end',
    };
  }
  if (sentinelPresent) {
    return {
      classification: 'partial',
      draftPreserved,
      fullTextPresent,
      insertionPosition,
    };
  }
  return {
    classification: 'absent',
    draftPreserved,
    fullTextPresent: false,
    insertionPosition: 'missing',
  };
}

const CHATGPT_HOSTS = new Set(['chatgpt.com', 'chat.openai.com']);

export type ComposerTargetDecision =
  | { ok: true; overrideUsed: boolean; host: string }
  | { ok: false; reason: 'url' | 'host' | 'session' };

/**
 * Host must be chatgpt.com or chat.openai.com. The tab URL must equal the
 * stored session URL unless the person set override. Override does not relax
 * the host check.
 */
export function assessComposerTarget(
  sessionRef: string,
  tabUrl: string,
  override: boolean,
): ComposerTargetDecision {
  let session: URL;
  let tab: URL;
  try {
    session = new URL(sessionRef);
    tab = new URL(tabUrl);
  } catch {
    return { ok: false, reason: 'url' };
  }
  if (!CHATGPT_HOSTS.has(tab.host)) return { ok: false, reason: 'host' };
  if (tab.href !== session.href && !override) return { ok: false, reason: 'session' };
  return { ok: true, overrideUsed: tab.href !== session.href, host: tab.host };
}
