export type AccountCapabilityStatus =
  | 'officially_supported'
  | 'experimentally_verified'
  | 'user_assisted'
  | 'unsupported'
  | 'unknown'
  | 'requires_additional_api_billing'
  | 'requires_native_application_permissions';

export type AccountAction =
  | 'open_native_application'
  | 'verify_connection'
  | 'manage_permissions';

export interface AccountCapability {
  name: string;
  statuses: AccountCapabilityStatus[];
  summary: string;
}

export interface ProviderAccountReport {
  id: 'chatgpt' | 'cursor' | 'claude' | 'grok';
  displayName: string;
  accountAuthentication: 'unavailable';
  accountConnected: false;
  identityVerified: false;
  subscriptionVerified: false;
  connectAccountAvailable: false;
  nativeApplicationConnection: boolean;
  actions: AccountAction[];
  capabilities: AccountCapability[];
}

/**
 * Declared account-integration capabilities.
 * A running application is not a connected account.
 * Official sign-in, where it exists, is unavailable to this unregistered application.
 */
export function providerAccountReports(): ProviderAccountReport[] {
  return [chatgptAccount(), cursorAccount(), claudeAccount(), grokAccount()];
}

export function providerAccountReport(id: string): ProviderAccountReport | undefined {
  return providerAccountReports().find((report) => report.id === id);
}

function chatgptAccount(): ProviderAccountReport {
  return {
    id: 'chatgpt',
    displayName: 'ChatGPT',
    accountAuthentication: 'unavailable',
    accountConnected: false,
    identityVerified: false,
    subscriptionVerified: false,
    connectAccountAvailable: false,
    nativeApplicationConnection: true,
    actions: ['open_native_application', 'verify_connection', 'manage_permissions'],
    capabilities: [
      capability('authenticate_account', ['officially_supported', 'unsupported'], 'Sign in with ChatGPT exists for participating apps. ContextBridge is not a registered client.'),
      capability('use_subscription', ['officially_supported', 'unsupported'], 'Plan usage is a Responses API path. ContextBridge does not call a model.'),
      capability('retrieve_identity', ['officially_supported', 'unsupported'], 'Identity scopes need a registered client. No unverified identity is shown.'),
      capability('retrieve_subscription', ['unsupported'], 'A running ChatGPT app is not subscription evidence.'),
      capability('list_projects', ['unsupported', 'user_assisted'], 'No Project list API. A visible name is not a project id.'),
      capability('create_projects', ['user_assisted', 'requires_native_application_permissions'], 'ContextBridge can fill the native Create project dialog. It does not press Create project.'),
      capability('list_conversations', ['unsupported'], 'Sign in with ChatGPT does not grant conversations.'),
      capability('open_conversations', ['officially_supported', 'user_assisted'], 'codex://threads/<id> opens a local chat after the person supplies the id.'),
      capability('create_conversations', ['officially_supported'], 'codex://threads/new opens a new local chat and does not send.'),
      capability('transfer_messages', ['user_assisted', 'requires_native_application_permissions'], 'Clipboard works. Composer insertion needs Accessibility. Send is never pressed.'),
      capability('retrieve_responses', ['requires_native_application_permissions', 'experimentally_verified'], 'Trusted capture was observed on 2026-12-21. Installed-app capture still needs Accessibility.'),
      capability('access_project_context', ['user_assisted'], 'ContextBridge stores an exact ChatGPT project name.'),
      capability('local_mcp', ['officially_supported', 'unsupported'], 'Desktop local MCP is limited to approved partners. No ChatGPT tool call has been recorded.'),
      capability('control_native_application', ['requires_native_application_permissions', 'experimentally_verified'], 'Activation was observed. A running process is not an account connection.'),
    ],
  };
}

function cursorAccount(): ProviderAccountReport {
  return {
    id: 'cursor',
    displayName: 'Cursor',
    accountAuthentication: 'unavailable',
    accountConnected: false,
    identityVerified: false,
    subscriptionVerified: false,
    connectAccountAvailable: false,
    nativeApplicationConnection: true,
    actions: ['open_native_application', 'verify_connection', 'manage_permissions'],
    capabilities: [
      capability('authenticate_account', ['unsupported'], 'No self-service third-party Cursor account sign-in is available to ContextBridge. CLI credentials are not reused.'),
      capability('use_subscription', ['unsupported'], 'Cursor subscription usage stays inside Cursor.'),
      capability('retrieve_identity', ['unsupported'], 'ContextBridge does not read Cursor session stores or CLI credentials.'),
      capability('retrieve_subscription', ['unsupported'], 'No documented third-party subscription API is available.'),
      capability('list_projects', ['user_assisted'], 'A Cursor project is a local folder the person chooses.'),
      capability('create_projects', ['user_assisted'], 'The person creates or opens a folder. ContextBridge can associate it.'),
      capability('list_conversations', ['unsupported'], 'Cursor publishes no Agent conversation id.'),
      capability('open_conversations', ['unsupported'], 'Documented deeplinks do not reopen an existing Agent chat.'),
      capability('create_conversations', ['officially_supported'], 'A prompt deeplink opens a confirmation dialog and does not insert into the current composer.'),
      capability('transfer_messages', ['user_assisted', 'requires_native_application_permissions'], 'Clipboard works. Composer insertion needs Accessibility.'),
      capability('retrieve_responses', ['requires_native_application_permissions', 'experimentally_verified'], 'Trusted capture was observed on 2026-12-21.'),
      capability('access_project_context', ['experimentally_verified'], 'Cursor MCP retrieval was observed on 2026-12-20. Installed-runtime retrieval still needs the person to enable the server.'),
      capability('local_mcp', ['officially_supported', 'experimentally_verified'], 'Cursor documents local stdio MCP. A handshake is not retrieval.'),
      capability('control_native_application', ['officially_supported', 'requires_native_application_permissions', 'experimentally_verified'], 'Folder restore was observed. An Agent conversation cannot be restored by id.'),
    ],
  };
}

function claudeAccount(): ProviderAccountReport {
  return {
    id: 'claude',
    displayName: 'Claude',
    accountAuthentication: 'unavailable',
    accountConnected: false,
    identityVerified: false,
    subscriptionVerified: false,
    connectAccountAvailable: false,
    nativeApplicationConnection: true,
    actions: ['open_native_application', 'verify_connection'],
    capabilities: [
      capability('authenticate_account', ['officially_supported', 'unsupported'], 'Sign in with Claude is a beta identity flow for registered apps. ContextBridge has no Claude OAuth app.'),
      capability('use_subscription', ['unsupported'], 'Sign in with Claude cannot use the Claude plan.'),
      capability('retrieve_identity', ['officially_supported', 'unsupported'], 'Identity requires a registered OAuth app.'),
      capability('retrieve_subscription', ['unsupported'], 'Sign-in does not share plan information.'),
      capability('list_projects', ['unsupported'], 'Sign-in does not share projects.'),
      capability('create_projects', ['unsupported'], 'No third-party Claude project creation path is used.'),
      capability('list_conversations', ['unsupported'], 'Sign-in does not share chats.'),
      capability('open_conversations', ['officially_supported', 'user_assisted'], 'claude://claude.ai/chat/<uuid> needs a pasted id.'),
      capability('create_conversations', ['officially_supported'], 'claude://claude.ai/new can open a new chat. ContextBridge does not send.'),
      capability('transfer_messages', ['user_assisted'], 'Clipboard works. Claude is outside the ChatGPT–Cursor transfer buttons.'),
      capability('retrieve_responses', ['unknown'], 'The installed Accessibility probe does not include the Claude bundle.'),
      capability('access_project_context', ['experimentally_verified'], 'Authorized Claude Desktop MCP retrieval was observed on 2026-12-18.'),
      capability('local_mcp', ['officially_supported', 'experimentally_verified'], 'Claude Desktop documents local MCP servers.'),
      capability('control_native_application', ['officially_supported', 'requires_native_application_permissions'], 'Documented deep links can open Claude Desktop.'),
    ],
  };
}

function grokAccount(): ProviderAccountReport {
  return {
    id: 'grok',
    displayName: 'Grok',
    accountAuthentication: 'unavailable',
    accountConnected: false,
    identityVerified: false,
    subscriptionVerified: false,
    connectAccountAvailable: false,
    nativeApplicationConnection: false,
    actions: ['verify_connection'],
    capabilities: [
      capability('authenticate_account', ['unsupported'], 'No public consumer Grok OAuth registration was found. CLI credentials are not reused.'),
      capability('use_subscription', ['unsupported'], 'Consumer Grok subscription is not exposed to ContextBridge.'),
      capability('retrieve_identity', ['unsupported'], 'No authorized identity flow is available.'),
      capability('retrieve_subscription', ['unsupported'], 'No authorized subscription API is available.'),
      capability('list_projects', ['unsupported'], 'No documented third-party Grok project list.'),
      capability('create_projects', ['unsupported'], 'ContextBridge does not create Grok projects.'),
      capability('list_conversations', ['unsupported'], 'No documented third-party conversation list.'),
      capability('open_conversations', ['unknown'], 'No official consumer Grok chat Mac app was found.'),
      capability('create_conversations', ['unsupported'], 'ContextBridge does not create Grok chats through a private API.'),
      capability('transfer_messages', ['user_assisted'], 'Clipboard only, if the person copies text.'),
      capability('retrieve_responses', ['unsupported'], 'No native Grok chat adapter is implemented.'),
      capability('access_project_context', ['unsupported'], 'No Grok MCP client id is registered.'),
      capability('local_mcp', ['requires_additional_api_billing', 'unsupported'], 'Documented remote MCP uses the Responses API and an API key.'),
      capability('control_native_application', ['unsupported'], 'Grok Bot and Grok Build are different products from consumer Grok chat.'),
    ],
  };
}

function capability(
  name: string,
  statuses: AccountCapabilityStatus[],
  summary: string,
): AccountCapability {
  return { name, statuses, summary };
}
