import { describe, expect, it } from 'vitest';

import { LOOPBACK_HOST, evaluateLoopbackRequest } from '../src/index.js';

const token = 'a'.repeat(32);
const policy = { port: 47321, expectedToken: token, allowedOrigins: ['http://127.0.0.1:47321'] };

describe('loopback policy', () => {
  it('rejects a non-loopback host, a missing origin, and a missing token', () => {
    expect(LOOPBACK_HOST).toBe('127.0.0.1');
    expect(
      evaluateLoopbackRequest(
        { hostHeader: 'example.com', originHeader: policy.allowedOrigins[0], tokenHeader: token },
        policy,
      ).reason,
    ).toBe('host');
    expect(
      evaluateLoopbackRequest(
        { hostHeader: '127.0.0.1:47321', originHeader: undefined, tokenHeader: token },
        policy,
      ).reason,
    ).toBe('origin');
    expect(
      evaluateLoopbackRequest(
        { hostHeader: '127.0.0.1:47321', originHeader: 'null', tokenHeader: token },
        policy,
      ).reason,
    ).toBe('origin');
    expect(
      evaluateLoopbackRequest(
        { hostHeader: 'localhost:47321', originHeader: 'https://evil.example', tokenHeader: token },
        policy,
      ).reason,
    ).toBe('origin');
    expect(
      evaluateLoopbackRequest(
        {
          hostHeader: '127.0.0.1:47321',
          originHeader: policy.allowedOrigins[0],
          tokenHeader: undefined,
        },
        policy,
      ).reason,
    ).toBe('token');
  });

  it('accepts loopback with the paired origin and token', () => {
    expect(
      evaluateLoopbackRequest(
        {
          hostHeader: '127.0.0.1:47321',
          originHeader: 'http://127.0.0.1:47321',
          tokenHeader: token,
        },
        policy,
      ),
    ).toEqual({ ok: true });
  });
});
