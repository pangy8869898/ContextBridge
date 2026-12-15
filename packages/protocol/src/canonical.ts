import { ProtocolError } from './errors.js';

/**
 * Canonical JSON for ContextBridge protocol objects.
 *
 * Rules, applied in this order:
 * 1. The value must be null, a boolean, a string, a finite integer, an array,
 *    or a plain object (prototype Object.prototype).
 * 2. undefined, NaN, Infinity, bigint, functions, symbols, Date, Map, Set,
 *    and class instances are rejected. They are not omitted.
 * 3. -0 is normalized to 0. No other number is rewritten.
 * 4. Array order is preserved. Holes and undefined elements are rejected.
 * 5. Object keys are the object's own enumerable string keys, sorted by
 *    UTF-16 code unit (the same order as relational string comparison).
 * 6. The sorted value is serialized with JSON.stringify: no insignificant
 *    whitespace, standard JSON string escapes, and non-ASCII characters left
 *    as Unicode code points rather than \u escapes.
 * 7. The SHA-256 input is the UTF-8 bytes of that string.
 *
 * Markdown is not an input to this function. JSON is the authoritative form.
 */
export function canonicalize(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (value === null) return null;
  if (typeof value === 'boolean' || typeof value === 'string') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || !Number.isInteger(value)) {
      throw new ProtocolError('CANONICAL_NUMBER', 'Only finite integers can be canonicalized.');
    }
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item === undefined) {
        throw new ProtocolError('CANONICAL_UNDEFINED', 'Undefined cannot be canonicalized.');
      }
      return normalize(item);
    });
  }
  if (typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== Object.prototype) {
      throw new ProtocolError('CANONICAL_OBJECT', 'Only plain objects can be canonicalized.');
    }
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item === undefined) {
        throw new ProtocolError('CANONICAL_UNDEFINED', 'Undefined cannot be canonicalized.');
      }
      out[key] = normalize(item);
    }
    return out;
  }
  throw new ProtocolError(
    'CANONICAL_TYPE',
    'This value cannot be canonicalized as ContextBridge JSON.',
  );
}
