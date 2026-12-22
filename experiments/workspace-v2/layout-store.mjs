import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const KNOWN = ['chatgpt', 'cursor', 'grok', 'claude-desktop'];

export function defaultLayout() {
  return {
    enabled: ['chatgpt', 'cursor', 'grok'],
    order: [...KNOWN],
    mode: 'triple',
    focused: null,
    bindings: {},
  };
}

export function saveLayout(file, layout) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(normalize(layout), null, 2));
}

export function loadLayout(file) {
  try {
    return normalize(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return defaultLayout();
  }
}

function normalize(layout) {
  const enabled = (layout.enabled ?? []).filter((id) => KNOWN.includes(id));
  return {
    enabled: enabled.length > 0 ? enabled : defaultLayout().enabled,
    order: [...new Set([...(layout.order ?? []), ...KNOWN])].filter((id) => KNOWN.includes(id)),
    mode: ['single', 'dual', 'triple'].includes(layout.mode) ? layout.mode : 'triple',
    focused: enabled.includes(layout.focused) ? layout.focused : null,
    bindings: layout.bindings && typeof layout.bindings === 'object' ? layout.bindings : {},
  };
}
