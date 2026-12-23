import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ContextBridgeError } from './errors.js';
import { type ContextStore } from './store.js';

export type CapturePolicy = 'manual' | 'automatic_draft';

export function getCapturePolicy(store: ContextStore, projectId: string): CapturePolicy {
  store.getProject(projectId);
  const policies = readPolicies(store);
  return policies[projectId] === 'manual' ? 'manual' : 'automatic_draft';
}

export function setCapturePolicy(store: ContextStore, projectId: string, policy: CapturePolicy): CapturePolicy {
  store.getProject(projectId);
  if (policy !== 'manual' && policy !== 'automatic_draft') {
    throw new ContextBridgeError('SCHEMA_INVALID', 'Capture policy must be manual or automatic_draft.');
  }
  const file = settingsPath(store);
  const current = readSettings(file);
  const policies = readPolicies(store);
  policies[projectId] = policy;
  current.capture_policies = policies;
  writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`, { mode: 0o600 });
  chmodSync(file, 0o600);
  return policy;
}

export function assertAutomaticDraftCapture(store: ContextStore, projectId: string): void {
  if (getCapturePolicy(store, projectId) === 'manual') {
    throw new ContextBridgeError(
      'NOT_APPROVED',
      'This project uses manual capture. Automatic drafts stay off until the person changes the capture policy.',
    );
  }
}

function settingsPath(store: ContextStore): string {
  return path.join(store.storageRoot, 'config', 'settings.json');
}

function readSettings(file: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

function readPolicies(store: ContextStore): Record<string, CapturePolicy> {
  const raw = readSettings(settingsPath(store)).capture_policies;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const policies: Record<string, CapturePolicy> = {};
  for (const [projectId, value] of Object.entries(raw)) {
    if (value === 'manual' || value === 'automatic_draft') policies[projectId] = value;
  }
  return policies;
}
