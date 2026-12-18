import type { ClientId } from '@contextbridge/protocol';

export type CapabilityState =
  | 'supported'
  | 'configured'
  | 'detected'
  | 'disconnected'
  | 'connected'
  | 'unsupported'
  | 'permission_required'
  | 'unverified';

export interface AdapterCapability {
  name: string;
  state: CapabilityState;
  evidence: string;
}

export interface AdapterReport {
  id: ClientId;
  displayName: string;
  bundleIds: string[];
  capabilities: AdapterCapability[];
}

/**
 * Declared capabilities. A running process is not a connection.
 * Cursor MCP stays disconnected until a client handshake is observed.
 */
export function adapterReports(): AdapterReport[] {
  return [chatgptAdapter(), cursorAdapter()];
}

export function adapterReport(id: string): AdapterReport | undefined {
  return adapterReports().find((adapter) => adapter.id === id);
}

function chatgptAdapter(): AdapterReport {
  return {
    id: 'chatgpt',
    displayName: 'ChatGPT',
    bundleIds: ['com.openai.chat', 'com.openai.codex'],
    capabilities: [
      {
        name: 'application_detection',
        state: 'supported',
        evidence: 'Bundle ids are known. The Mac app checks whether a process is running.',
      },
      {
        name: 'clipboard_import',
        state: 'supported',
        evidence: 'The person pastes or imports the clipboard into one project.',
      },
      {
        name: 'clipboard_export',
        state: 'supported',
        evidence: 'The person copies the approved delivery text.',
      },
      {
        name: 'application_activation',
        state: 'unverified',
        evidence: 'Opening ChatGPT was not tested from ContextBridge.',
      },
      {
        name: 'accessibility_capture',
        state: 'permission_required',
        evidence: 'The Accessibility probe printed trusted false on 2026-12-18.',
      },
      {
        name: 'context_insertion',
        state: 'unverified',
        evidence: 'No input field was written.',
      },
      {
        name: 'browser_capture',
        state: 'unverified',
        evidence: 'The extension has fixture tests and has not been run on a live tab.',
      },
      {
        name: 'mcp',
        state: 'unverified',
        evidence: 'No ChatGPT process has called a ContextBridge tool.',
      },
    ],
  };
}

function cursorAdapter(): AdapterReport {
  return {
    id: 'cursor',
    displayName: 'Cursor',
    bundleIds: ['com.todesktop.230313mzl4w4u92'],
    capabilities: [
      {
        name: 'application_detection',
        state: 'supported',
        evidence:
          'Cursor.app uses this bundle id. The localized name Grok Build is the same application.',
      },
      {
        name: 'clipboard_import',
        state: 'supported',
        evidence: 'The person imports clipboard text and names Cursor as the source.',
      },
      {
        name: 'clipboard_export',
        state: 'supported',
        evidence: 'The person copies the approved delivery text and pastes it in Cursor.',
      },
      {
        name: 'application_activation',
        state: 'unverified',
        evidence: 'ContextBridge has not activated Cursor.',
      },
      {
        name: 'accessibility_capture',
        state: 'permission_required',
        evidence: 'The Accessibility probe printed trusted false on 2026-12-18.',
      },
      {
        name: 'context_insertion',
        state: 'unverified',
        evidence: 'No Cursor input field was written.',
      },
      {
        name: 'mcp',
        state: 'disconnected',
        evidence:
          'The project server is configured and the workbench state was disconnected. No handshake has been recorded.',
      },
    ],
  };
}
