import { timingSafeEqual } from 'node:crypto';

/**
 * Decisions for a future loopback HTTP interface. Phase 1 does not listen.
 * A process running as the person can still read the token file; that limit
 * is not solved by these checks.
 */
export interface HttpRequestView {
  hostHeader: string | undefined;
  originHeader: string | undefined;
  tokenHeader: string | undefined;
}

export interface HttpPolicy {
  port: number;
  expectedToken: string;
  allowedOrigins: readonly string[];
}

export type HttpDecision =
  | { ok: true }
  | { ok: false; status: 400 | 401 | 403; reason: 'host' | 'origin' | 'token' };

export function evaluateLoopbackRequest(
  request: HttpRequestView,
  policy: HttpPolicy,
): HttpDecision {
  const host = request.hostHeader ?? '';
  const allowedHosts = new Set([`127.0.0.1:${policy.port}`, `localhost:${policy.port}`]);
  if (!allowedHosts.has(host)) return { ok: false, status: 400, reason: 'host' };
  const origin = request.originHeader;
  if (
    origin === undefined ||
    origin.length === 0 ||
    origin === 'null' ||
    !policy.allowedOrigins.includes(origin)
  ) {
    return { ok: false, status: 403, reason: 'origin' };
  }
  if (!tokenMatches(request.tokenHeader, policy.expectedToken)) {
    return { ok: false, status: 401, reason: 'token' };
  }
  return { ok: true };
}

function tokenMatches(presented: string | undefined, expected: string): boolean {
  if (presented === undefined || presented.length !== expected.length || expected.length < 32)
    return false;
  return timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
}

/** The future listener must bind this address and no other. */
export const LOOPBACK_HOST = '127.0.0.1';
