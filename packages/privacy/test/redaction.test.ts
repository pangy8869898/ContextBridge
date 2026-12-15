import { describe, expect, it } from 'vitest';

import { SCANNER_LIMITATION, applyRedactions, scanForSecrets, scanText } from '../src/index.js';

function categories(text: string): string[] {
  return scanForSecrets(text).map((finding) => finding.category);
}

describe('scanForSecrets', () => {
  it('states that a clean scan is not a guarantee', () => {
    expect(scanText('hello').findings).toEqual([]);
    expect(SCANNER_LIMITATION).toContain('does not mean');
  });

  it('finds email addresses but skips documentation domains', () => {
    expect(categories('contact me at jordan.riley@fastmail.com')).toContain('email');
    expect(categories('like user@example.com in the docs')).not.toContain('email');
  });

  it('finds phone numbers with enough digits and skips years', () => {
    expect(categories('call +1 415 555 0173 tomorrow')).toContain('phone');
    expect(categories('released in 2024 and updated in 2025')).not.toContain('phone');
  });

  it('finds vendor API keys', () => {
    expect(categories('key sk-abcdefghijklmnopqrstuvwx')).toContain('apiKey');
    expect(categories('aws AKIAIOSFODNN7EXAMPLE done')).toContain('apiKey');
    expect(categories('gh token ghp_abcdefghijklmnopqrstuvwxyz012345')).toContain('apiKey');
  });

  it('finds password and token assignments, preserving the key name', () => {
    const findings = scanForSecrets('password = hunter22secret');
    expect(findings[0]?.category).toBe('password');
    expect(findings[0]?.replacement).toBe('password=[REDACTED_PASSWORD]');
    const token = scanForSecrets('api_key: "abc123def456ghi789"');
    expect(token[0]?.category).toBe('token');
    expect(token[0]?.replacement).toContain('[REDACTED_TOKEN]');
  });

  it('finds private key blocks', () => {
    const pem = '-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----';
    expect(categories(pem)).toContain('privateKey');
  });

  it('validates credit cards with Luhn', () => {
    expect(categories('card 4111 1111 1111 1111 exp 12/28')).toContain('creditCard');
    expect(categories('number 1234 5678 9012 3456')).not.toContain('creditCard');
  });

  it('finds routable IPs but skips loopback', () => {
    expect(categories('server at 203.0.113.7 is down')).toContain('ipAddress');
    expect(categories('bind to 127.0.0.1 locally')).not.toContain('ipAddress');
  });

  it('finds home-directory paths', () => {
    expect(categories('stored in /Users/alexdev/projects/secret-app/notes.txt')).toContain(
      'filePath',
    );
    expect(categories('C:\\Users\\alexdev\\Documents\\report.docx')).toContain('filePath');
  });

  it('finds env-var values but skips boolean/env-name noise', () => {
    expect(categories('DATABASE_URL=postgres://db.internal:5432/app')).toContain('envVar');
    expect(categories('NODE_ENV=production')).not.toContain('envVar');
  });

  it('finds Authorization headers, cookies and JWTs', () => {
    expect(categories('Authorization: Bearer abcdef123456789')).toContain('authHeader');
    expect(categories('Cookie: session=deadbeefcafe; theme=dark')).toContain('cookie');
    expect(
      categories('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N'),
    ).toContain('jwt');
  });

  it('does not double-report overlapping matches', () => {
    const findings = scanForSecrets(
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abcdefgh',
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]?.category).toBe('authHeader');
  });

  it('returns findings sorted by position with context snippets', () => {
    const findings = scanForSecrets('first jordan@fastmail.com then 203.0.113.7');
    expect(findings.map((finding) => finding.category)).toEqual(['email', 'ipAddress']);
    expect(findings[0]?.context).toContain('jordan@fastmail.com');
  });
});

describe('applyRedactions', () => {
  it('replaces only the selected findings and keeps offsets correct', () => {
    const text = 'mail jordan@fastmail.com key sk-abcdefghijklmnopqrstuvwx end';
    const findings = scanForSecrets(text);
    const apiKey = findings.find((finding) => finding.category === 'apiKey');
    expect(apiKey).toBeDefined();
    const out = applyRedactions(text, findings, new Set([apiKey?.id ?? '']));
    expect(out).toContain('[REDACTED_API_KEY]');
    expect(out).toContain('jordan@fastmail.com');
    expect(out.endsWith('end')).toBe(true);
  });

  it('handles redacting everything', () => {
    const text = 'mail jordan@fastmail.com and 203.0.113.7';
    const findings = scanForSecrets(text);
    const out = applyRedactions(text, findings, new Set(findings.map((finding) => finding.id)));
    expect(out).toBe('mail [REDACTED_EMAIL] and [REDACTED_IP]');
  });
});
