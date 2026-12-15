/**
 * Heuristic sensitive-information scanner.
 *
 * Adapted from AI Relay `src/core/redaction/scanner.ts`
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
 * Modifications: finding ids are deterministic (`red:<category>:<start>:<end>`)
 * instead of AI Relay's `generateId`. The patterns, severity order, overlap
 * rule, and `applyRedactions` offset behavior are unchanged. Applying a
 * redaction is a pure string function. The Core writes a new packet; this
 * module never edits a stored packet and never deletes source text by itself.
 *
 * A clean result does not mean the text contains no secret. A novel secret can
 * pass. A documentation example can be flagged.
 */

export const SCANNER_LIMITATION =
  'Heuristic scan only. A clean result does not mean the text contains no secrets. A flagged result is a candidate for review, not proof.';

export type RedactionCategory =
  | 'email'
  | 'phone'
  | 'apiKey'
  | 'token'
  | 'password'
  | 'privateKey'
  | 'creditCard'
  | 'ipAddress'
  | 'filePath'
  | 'envVar'
  | 'authHeader'
  | 'cookie'
  | 'jwt';

export type RedactionSeverity = 'high' | 'medium' | 'low';

export interface RedactionFinding {
  id: string;
  category: RedactionCategory;
  severity: RedactionSeverity;
  /** The matched text, shown so the person can review it. Not stored in receipts. */
  match: string;
  replacement: string;
  start: number;
  end: number;
  context: string;
}

export const CATEGORY_INFO: Record<
  RedactionCategory,
  { label: string; severity: RedactionSeverity; preselect: boolean }
> = {
  privateKey: { label: 'Private key', severity: 'high', preselect: true },
  apiKey: { label: 'API key', severity: 'high', preselect: true },
  jwt: { label: 'JWT token', severity: 'high', preselect: true },
  authHeader: { label: 'Authorization header', severity: 'high', preselect: true },
  cookie: { label: 'Cookie', severity: 'high', preselect: true },
  token: { label: 'Access token / secret', severity: 'high', preselect: true },
  password: { label: 'Password assignment', severity: 'high', preselect: true },
  creditCard: { label: 'Credit card number', severity: 'high', preselect: true },
  email: { label: 'Email address', severity: 'medium', preselect: true },
  phone: { label: 'Phone number', severity: 'medium', preselect: true },
  ipAddress: { label: 'IP address', severity: 'low', preselect: false },
  filePath: { label: 'Personal file path', severity: 'low', preselect: false },
  envVar: { label: 'Environment variable value', severity: 'low', preselect: false },
};

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    const code = digits.charCodeAt(i);
    let d = code - 48;
    if (alt) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    alt = !alt;
  }
  return sum % 10 === 0;
}

interface PatternDef {
  category: RedactionCategory;
  pattern: RegExp;
  replacement: string | ((match: RegExpExecArray) => string);
  validate?: (match: RegExpExecArray) => boolean;
}

const PATTERNS: PatternDef[] = [
  {
    category: 'privateKey',
    pattern:
      /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----[\s\S]*?-----END (?:RSA |EC |DSA |OPENSSH |ENCRYPTED |PGP )?PRIVATE KEY(?: BLOCK)?-----/g,
    replacement: '[REDACTED_PRIVATE_KEY]',
  },
  {
    category: 'authHeader',
    pattern: /\bAuthorization:\s*(?:Bearer|Basic|Token|token)\s+[A-Za-z0-9._\-+/=]{8,}/g,
    replacement: 'Authorization: [REDACTED_AUTH_HEADER]',
  },
  {
    category: 'cookie',
    pattern: /\b(?:Set-Cookie|Cookie):\s*[^\r\n]{8,}/g,
    replacement: (match) =>
      `${match[0].startsWith('Set-Cookie') ? 'Set-Cookie' : 'Cookie'}: [REDACTED_COOKIE]`,
  },
  {
    category: 'jwt',
    pattern: /\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g,
    replacement: '[REDACTED_JWT]',
  },
  {
    category: 'apiKey',
    pattern:
      /\b(?:sk-(?:ant-|proj-)?[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{30,}|ya29\.[0-9A-Za-z_-]{20,}|(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{16,}|glpat-[A-Za-z0-9_-]{16,}|npm_[A-Za-z0-9]{30,}|SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,})\b/g,
    replacement: '[REDACTED_API_KEY]',
  },
  {
    category: 'password',
    pattern: /\b(password|passwd|pwd)\b\s*["']?\s*[:=]\s*["']?([^\s"',;]{6,})/gi,
    replacement: (match) => `${match[1]}=[REDACTED_PASSWORD]`,
  },
  {
    category: 'token',
    pattern:
      /\b(api[_-]?key|api[_-]?secret|access[_-]?token|auth[_-]?token|client[_-]?secret|secret[_-]?key|private[_-]?token)\b\s*["']?\s*[:=]\s*["']?([A-Za-z0-9_\-./+]{12,})/gi,
    replacement: (match) => `${match[1]}=[REDACTED_TOKEN]`,
  },
  {
    category: 'creditCard',
    pattern: /(?<![\d-])(?:\d[ -]?){13,19}(?![\d-])/g,
    replacement: '[REDACTED_CARD_NUMBER]',
    validate: (match) => {
      const digits = match[0].replace(/[ -]/g, '');
      return digits.length >= 13 && digits.length <= 19 && luhnValid(digits);
    },
  },
  {
    category: 'email',
    pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED_EMAIL]',
    validate: (match) => !/@(?:example\.(?:com|org|net)|test\.com|localhost)$/i.test(match[0]),
  },
  {
    category: 'phone',
    pattern:
      /(?<![\dA-Za-z/._-])\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3}[\s.-]?\d{3,4}(?![\dA-Za-z._-])/g,
    replacement: '[REDACTED_PHONE]',
    validate: (match) => {
      const digits = match[0].replace(/\D/g, '');
      return digits.length >= 9 && digits.length <= 15;
    },
  },
  {
    category: 'ipAddress',
    pattern: /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g,
    replacement: '[REDACTED_IP]',
    validate: (match) => match[0] !== '127.0.0.1' && match[0] !== '0.0.0.0',
  },
  {
    category: 'filePath',
    pattern:
      /(?:\/(?:Users|home)\/[\w.-]+(?:\/[\w. -]+)*|[A-Za-z]:\\Users\\[\w.-]+(?:\\[\w. -]+)*)/g,
    replacement: '[REDACTED_PATH]',
  },
  {
    category: 'envVar',
    pattern: /\b([A-Z][A-Z0-9_]{3,})=([^\s"']{8,})/g,
    replacement: (match) => `${match[1]}=[REDACTED_ENV_VALUE]`,
    validate: (match) =>
      !/^\[REDACTED/.test(match[2] ?? '') &&
      !/^(?:true|false|production|development|test)$/i.test(match[2] ?? ''),
  },
];

function contextAround(text: string, start: number, end: number): string {
  const from = Math.max(0, start - 24);
  const to = Math.min(text.length, end + 24);
  return `${from > 0 ? '…' : ''}${text.slice(from, to)}${to < text.length ? '…' : ''}`;
}

function findingId(category: RedactionCategory, start: number, end: number): string {
  return `red:${category}:${start}:${end}`;
}

/**
 * Scan text for potentially sensitive content. Overlapping findings are
 * resolved in favor of the earlier pattern in PATTERNS (ordered by severity)
 * and the longer match. Nothing in the input is modified.
 */
export function scanForSecrets(text: string): RedactionFinding[] {
  const findings: RedactionFinding[] = [];
  for (const def of PATTERNS) {
    def.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = def.pattern.exec(text)) !== null) {
      if (def.validate && !def.validate(match)) continue;
      const start = match.index;
      const end = start + match[0].length;
      const overlaps = findings.some((finding) => start < finding.end && end > finding.start);
      if (overlaps) continue;
      findings.push({
        id: findingId(def.category, start, end),
        category: def.category,
        severity: CATEGORY_INFO[def.category].severity,
        match: match[0],
        replacement:
          typeof def.replacement === 'function' ? def.replacement(match) : def.replacement,
        start,
        end,
        context: contextAround(text, start, end),
      });
      if (findings.length >= 500) return findings.sort((a, b) => a.start - b.start);
    }
  }
  return findings.sort((a, b) => a.start - b.start);
}

export function scanText(text: string): { findings: RedactionFinding[]; limitation: string } {
  return { findings: scanForSecrets(text), limitation: SCANNER_LIMITATION };
}

/** Apply the selected findings. Replaces from the end so earlier offsets stay valid. */
export function applyRedactions(
  text: string,
  findings: readonly RedactionFinding[],
  selectedIds: ReadonlySet<string>,
): string {
  const chosen = findings
    .filter((finding) => selectedIds.has(finding.id))
    .sort((a, b) => b.start - a.start);
  let out = text;
  for (const finding of chosen) {
    out = out.slice(0, finding.start) + finding.replacement + out.slice(finding.end);
  }
  return out;
}
