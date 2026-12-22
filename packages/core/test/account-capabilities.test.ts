import { describe, expect, it } from 'vitest';

import { providerAccountReport, providerAccountReports } from '../src/account-capabilities.js';

describe('account integration capabilities', () => {
  it('keeps account authentication unavailable and never treats a provider as connected', () => {
    const reports = providerAccountReports();
    expect(reports.map((report) => report.id)).toEqual(['chatgpt', 'cursor', 'claude', 'grok']);
    for (const report of reports) {
      expect(report.accountAuthentication).toBe('unavailable');
      expect(report.accountConnected).toBe(false);
      expect(report.identityVerified).toBe(false);
      expect(report.subscriptionVerified).toBe(false);
      expect(report.connectAccountAvailable).toBe(false);
      expect(report.actions).not.toContain('connect_account');
      expect(report.capabilities.some((item) => item.name === 'authenticate_account')).toBe(true);
    }
    expect(providerAccountReport('chatgpt')?.nativeApplicationConnection).toBe(true);
    expect(providerAccountReport('cursor')?.actions).toContain('open_native_application');
    expect(providerAccountReport('grok')?.nativeApplicationConnection).toBe(false);
    expect(providerAccountReport('grok')?.actions).not.toContain('open_native_application');
    expect(providerAccountReport('claude')?.capabilities.find((item) => item.name === 'use_subscription')?.statuses).toEqual([
      'unsupported',
    ]);
  });
});
