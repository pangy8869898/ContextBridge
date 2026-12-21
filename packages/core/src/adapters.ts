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
 * MCP stays disconnected or unverified until an authenticated request is recorded.
 */
export interface McpClientActivity {
  clientId: string;
  lastHandshakeAt: string | null;
  lastMethod: string | null;
  lastToolAt: string | null;
  lastToolName: string | null;
}

export function adapterReports(activity: McpClientActivity[] = []): AdapterReport[] {
  return [chatgptAdapter(activity), cursorAdapter(activity), claudeDesktopAdapter(activity)];
}

function mcpCapability(
  activity: McpClientActivity[],
  clientId: string,
  idleEvidence: string,
  idleState: CapabilityState = 'disconnected',
): AdapterCapability {
  const observed = activity.find((item) => item.clientId === clientId && item.lastHandshakeAt);
  if (!observed?.lastHandshakeAt) {
    return { name: 'mcp', state: idleState, evidence: idleEvidence };
  }
  const tool = observed.lastToolName
    ? ` Last recorded tool: ${observed.lastToolName}.`
    : '';
  return {
    name: 'mcp',
    state: 'connected',
    evidence: `An authenticated MCP request from this client was recorded at ${observed.lastHandshakeAt}.${tool} A handshake is not memory retrieval.`,
  };
}

export function adapterReport(id: string): AdapterReport | undefined {
  return adapterReports().find((adapter) => adapter.id === id);
}

function chatgptAdapter(activity: McpClientActivity[]): AdapterReport {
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
      mcpCapability(
        activity,
        'chatgpt',
        'No ChatGPT process has called a ContextBridge tool.',
        'unverified',
      ),
    ],
  };
}

function cursorAdapter(activity: McpClientActivity[]): AdapterReport {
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
      mcpCapability(
        activity,
        'cursor',
        'No authenticated Cursor MCP request has been recorded in this store. A running process is not a connection.',
      ),
    ],
  };
}

function claudeDesktopAdapter(activity: McpClientActivity[]): AdapterReport {
  return {
    id: 'claude-desktop',
    displayName: 'Claude Desktop',
    bundleIds: ['com.anthropic.claudefordesktop'],
    capabilities: [
      {
        name: 'application_detection',
        state: 'supported',
        evidence:
          'Claude.app is bundle com.anthropic.claudefordesktop. On 2026-12-18 the installed copy was version 19.9903.1. A running process is reported separately and is not a connection.',
      },
      {
        name: 'application_activation',
        state: 'unverified',
        evidence:
          'The Mac app can open the documented claude:// URL. This session did not confirm that Claude Desktop came to the front.',
      },
      {
        name: 'conversation_create',
        state: 'unsupported',
        evidence:
          'Anthropic documents claude://claude.ai/new. It has no title parameter. The optional q parameter prefills a prompt and does not send. ContextBridge does not pass q and does not invent a conversation id.',
      },
      {
        name: 'conversation_binding',
        state: 'supported',
        evidence:
          'A person can paste claude://claude.ai/chat/<uuid> or https://claude.ai/chat/<uuid>. The sidebar title is not read.',
      },
      {
        name: 'conversation_reopen',
        state: 'unverified',
        evidence:
          'Anthropic documents claude://claude.ai/chat/<id>. The Mac app opens that URL when a binding exists. An invalid id opens recent chats, so only a pasted UUID is stored. This session has not confirmed the window.',
      },
      {
        name: 'clipboard_import',
        state: 'supported',
        evidence: 'The person imports clipboard text and names Claude Desktop as the source.',
      },
      {
        name: 'clipboard_export',
        state: 'supported',
        evidence: 'The person copies the approved delivery text and pastes it in Claude Desktop.',
      },
      {
        name: 'accessibility_capture',
        state: 'unverified',
        evidence:
          'The installed Accessibility probe does not include this bundle and was not rebuilt. No Claude window text was read.',
      },
      {
        name: 'context_insertion',
        state: 'unverified',
        evidence:
          'The documented q parameter can prefill a prompt. ContextBridge does not put project text into it and does not send.',
      },
      mcpCapability(
        activity,
        'claude-desktop',
        'No authenticated Claude Desktop MCP request has been recorded in this store. A Claude log line and a running stdio process are separate checks.',
      ),
    ],
  };
}
