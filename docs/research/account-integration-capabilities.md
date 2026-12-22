# Account integration capabilities

This is a 2026-12-22 study of account-level integration. It is not one of the unmodified notes copied into this folder on 2026-12-15. Live ContextBridge product status remains in the [capability matrix](../integrations/capability-matrix.md). Earlier workspace notes in [provider-capability-matrix.md](provider-capability-matrix.md) are not repeated here except where an account-integration question was still unresolved.

Authentication is not authorization. A signed-in consumer account does not grant projects, conversations, subscription benefits, native application control, or shared memory. Official CLI credentials are not reusable by a third-party application. A running application is not a connected account.

ContextBridge does not call a model, does not buy API credits, and does not read another product's private credentials.

## Status words

| Status | Meaning |
| --- | --- |
| Officially supported | The provider documents this mechanism for third-party applications. |
| Experimentally verified | ContextBridge observed the behavior with a real application. The date is named. |
| User-assisted | The person completes the step in the native application or pastes an identifier. |
| Unsupported | No legitimate documented mechanism exists, or ContextBridge refuses the path. |
| Unknown | Official documentation did not settle the question, and this study did not verify it. |
| Requires additional API billing | The documented path uses a provider API key or billed API usage, not the consumer subscription alone. |
| Requires native application permissions | The path needs a macOS permission such as Accessibility, or a native application grant. |

A cell can carry more than one status. Official identity sign-in can be officially supported while conversation access stays unsupported.

## What ContextBridge will implement

Official third-party account authentication is not available to ContextBridge today for ChatGPT, Cursor, Claude, or Grok. Native account session verification is a separate question. The Connections page therefore offers a clearly labeled native application connection where a native application exists. It does not show a fake login button. It does not claim that an account is signed in because an application is running. It does not display an unverified identity or subscription.

## Native account session verification

This 2026-12-22 check asked whether ContextBridge can tell that a person is already signed in to an installed native application, without owning that person's credentials.

| Provider | Observable indicator | Result |
| --- | --- | --- |
| ChatGPT desktop | Application menu item `Log Out`, distinct from the Apple menu | Experimentally verified on 2026-12-22 with a trusted Accessibility probe. The ChatGPT window tree did not expose a sign-in or sign-out control. An avatar, project list, or composer is not proof. |
| ChatGPT Classic | Application menu had Settings and no Log Out | Not verified from the application menu. |
| Cursor | Application menu had Preferences and no Log Out. Desktop CLI `--status` reports process diagnostics, not account session. | Not verified. CLI authentication is not the desktop session. |
| Claude Desktop | Official check is the profile or account settings. The application menu had Settings and no Log Out. The bounded window probe did not expose a sign-in or sign-out control. | Not verified unless a later trusted inspection sees a reliable control. |
| Grok chat | No consumer Mac chat application is treated as installed. | Verification unavailable. |

Apple-menu `Log Out` items are macOS user logout. They are ignored. ContextBridge does not store account names, emails, cookies, or tokens. If Accessibility is missing, the account session is Verification unavailable. Connection verification does not send a message.

macOS Keychain is reserved for credentials ContextBridge is authorized to manage. No such provider account credential exists yet, so none is stored.

## ChatGPT

Primary sources:

- [Sign in with ChatGPT](https://developers.openai.com/siwc)
- [Sign in with ChatGPT quickstart](https://developers.openai.com/siwc/quickstart)
- [ChatGPT plan usage for open-source apps](https://developers.openai.com/siwc/token-sharing-open-source)
- [Using your ChatGPT plan in other apps and sites](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)
- [ChatGPT desktop commands and deep links](https://learn.chatgpt.com/docs/reference/commands)
- [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Submit desktop-only plugins](https://developers.openai.com/plugins/deploy/desktop-only)

Sign in with ChatGPT is OpenID Connect with PKCE. Identity scopes `openid profile email` can return a stable account identifier, name, email address, and profile picture. Those identity scopes do not grant ChatGPT conversations or OpenAI API resources. Using a ChatGPT plan requires separate Responses API scopes. Plan usage does not grant conversations or memories, and it does not share an OpenAI API key. Commercial sign-in is a limited partner trial. Open-source plan usage is a documented inference path. ContextBridge is not a participating partner, is not an inference client, and does not request plan-usage scopes.

| Capability | Status | Evidence and limitation |
| --- | --- | --- |
| Authenticate an existing consumer account | Officially supported for participating apps. Unsupported for ContextBridge today. | Sign in with ChatGPT exists. Commercial access is a limited partner trial. ContextBridge has no registered client. A fake Connect Account button is refused. |
| Use an existing subscription | Officially supported for participating apps that request plan-usage scopes. Unsupported for ContextBridge. | Plan usage is Responses API inference. ContextBridge does not call a model. |
| Retrieve account identity | Officially supported for participating identity clients. Unsupported for ContextBridge today. | Identity requires a registered Sign in with ChatGPT client. ContextBridge does not display an unverified name or email. |
| Retrieve subscription information | Unsupported for ContextBridge. | Plan eligibility is not exposed to an unregistered third-party app. ContextBridge does not infer a plan from a running application. |
| List existing projects | Unsupported. User-assisted for a visible name. | Official commands document no ChatGPT Project list API and no Project deep link. A sidebar name is not a project id. |
| Create projects | User-assisted. Requires native application permissions. | On 2026-12-22 the installed ChatGPT app exposed Add new project and a Create project dialog. ContextBridge can open that dialog and fill a name when Accessibility is trusted. It does not press Create project. |
| List conversations | Unsupported. | No official third-party conversation list is documented. Sign in with ChatGPT does not grant conversations. |
| Open existing conversations | Officially supported as a deep link. User-assisted to obtain the id. Experimentally verified only as activation, not as conversation identification. | `codex://threads/<thread-id>` opens a local chat. Copy chat deep link is documented. A pasted link is required. A window title is not an id. |
| Create conversations | Officially supported as a deep link. | `codex://threads/new` opens a new local chat and does not send. Opening a chat is not creating a ChatGPT project. |
| Transfer messages | User-assisted, or Requires native application permissions. | Clipboard works. Composer insertion needs Accessibility. ContextBridge never presses Send. |
| Retrieve completed responses | Requires native application permissions. Experimentally verified on 2026-12-21 with a trusted copy. | The Copy control on a completed response can be used. Installed-app capture remains blocked while Accessibility is missing. |
| Access project context | User-assisted. | ContextBridge stores `name:<exact name>`. ChatGPT does not expose a project id through a documented third-party API. |
| Connect to a local MCP server | Officially supported only for approved partners on desktop. Unsupported for ordinary ChatGPT web. | Web custom MCP needs a public HTTPS endpoint or Secure MCP Tunnel, on Business or Enterprise/Edu. Desktop local MCP submissions are limited to approved partners. No ChatGPT tool call has been recorded. |
| Control the native application | Requires native application permissions. Experimentally verified for activation. | Open ChatGPT can activate `com.openai.codex`. Accessibility is required to read or insert. A running process is not an account connection. |

Legitimate alternatives investigated: Sign in with ChatGPT identity, ChatGPT plan usage, documented `codex://` links, user-assisted project naming, clipboard transfer, and partner-only local MCP. Cookie extraction, private ChatGPT APIs, and Codex CLI credential reuse were refused.

## Cursor

Primary sources:

- [Cursor MCP documentation](https://cursor.com/docs/mcp)
- [Cursor deeplinks](https://cursor.com/docs/reference/deeplinks)
- [Cursor CLI authentication](https://cursor.com/docs/cli/reference/authentication)
- [Grok Build OAuth applications](https://docs.grok.com/build/agents-window/security/oauth-applications)
- [Sign in with Cursor feature request](https://forum.cursor.com/t/sign-in-with-cursor-oauth-for-third-party-apps-using-users-cursor-plans/177035)

Some installed builds localize the Cursor application name as Grok Build. That is the same application, bundle `com.todesktop.230313mzl4w4u92`. It is not the consumer Grok chat product.

Cursor documents MCP so Cursor can connect to external servers. That is not a third-party application authenticating a Cursor account. CLI browser login and API keys authenticate Cursor's own CLI. Those credentials are not a ContextBridge account connection. A public "Sign in with Cursor" for third-party apps remains a feature request. Grok Build OAuth applications exist and are currently available to select partners. ContextBridge is not a registered partner. The documented example scope `agent:*` is for running agents, which would be a separate authorization from listing local conversations. ContextBridge does not register a partner OAuth client, does not reuse CLI login, and does not call `cursor.com/loginDeepControl`.

| Capability | Status | Evidence and limitation |
| --- | --- | --- |
| Authenticate an existing consumer account | Unsupported for ContextBridge. | No self-service third-party Cursor account sign-in is available. Partner OAuth is not open to this application. CLI login is for Cursor's CLI. |
| Use an existing subscription | Unsupported for ContextBridge. | Cursor subscription usage stays inside Cursor. API keys and Cloud Agent APIs are billed Cursor API paths, not a local account connection. |
| Retrieve account identity | Unsupported. | ContextBridge does not read Cursor's local session store or CLI credentials. |
| Retrieve subscription information | Unsupported. | No documented third-party subscription API is available to ContextBridge. |
| List existing projects | User-assisted. | A Cursor project is a local folder the person chooses. There is no documented third-party project list API for the desktop app. |
| Create projects | User-assisted. | The person creates or opens a folder. ContextBridge can associate an existing folder. |
| List conversations | Unsupported. | Cursor publishes no Agent conversation id. |
| Open existing conversations | Unsupported. | Documented deeplinks are prompt, command, and rule. None reopens an existing Agent chat. |
| Create conversations | Officially supported as a prompt deeplink, with user confirmation. | `cursor://anysphere.cursor-deeplink/prompt` opens a confirmation dialog. On 2026-12-21 that dialog was not composer insertion. ContextBridge does not press Create Chat. |
| Transfer messages | User-assisted, or Requires native application permissions. | Clipboard works. Composer insertion needs Accessibility. |
| Retrieve completed responses | Requires native application permissions. Experimentally verified on 2026-12-21 with a trusted copy. | Copy message in the chat transcript can be used. Installed-app capture remains blocked while Accessibility is missing. |
| Access project context | Experimentally verified for MCP retrieval on 2026-12-20. Current installed-runtime retrieval is not observed. | Cursor can call ContextBridge MCP tools after the person configures the server. A handshake is not retrieval. |
| Connect to a local MCP server | Officially supported. Experimentally verified. | Cursor documents stdio, SSE, and Streamable HTTP. ContextBridge uses a local stdio proxy. The person must enable the server. |
| Control the native application | Officially supported for opening a folder. Requires native application permissions for window reading. Experimentally verified for folder restore. | Opening Cursor and restoring an associated folder were observed. An Agent conversation cannot be restored by id. |

Legitimate alternatives investigated: native application detection, folder open, documented deeplinks, MCP, clipboard, and Accessibility. Reverse-engineered login handshakes, local session databases, and CLI credential reuse were refused.

## Claude

Primary sources:

- [Let people sign in with Claude](https://platform.claude.com/docs/en/manage-claude/oauth-apps/sign-in-with-claude)
- [Use your Claude account to sign in to other apps](https://support.claude.com/en/articles/19079089-use-your-claude-account-to-sign-in-to-other-apps)
- [Getting started with local MCP servers on Claude Desktop](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)

Sign in with Claude is a beta OpenID Connect flow. The app receives an identifier and, if requested, name and email. Approving sign-in does not share chats, projects, files, or memory. The app cannot use Claude for the person, use the Claude plan, or bill through Claude. A new OAuth app starts in testing and needs Anthropic review before other people can sign in. ContextBridge has no registered Claude OAuth app. Implementation priority remains ChatGPT and Cursor. The Connections page still reports Claude honestly.

| Capability | Status | Evidence and limitation |
| --- | --- | --- |
| Authenticate an existing consumer account | Officially supported for registered apps, in beta. Unsupported for ContextBridge today. | ContextBridge has no Claude Console OAuth app. A fake login button is refused. |
| Use an existing subscription | Unsupported. | Sign in with Claude cannot use the Claude plan. Linked billing is a separate Console feature and is not a consumer subscription handoff. |
| Retrieve account identity | Officially supported for registered apps. Unsupported for ContextBridge today. | Identity requires a registered OAuth app. ContextBridge does not display an unverified Claude identity. |
| Retrieve subscription information | Unsupported. | Sign-in does not share plan information. |
| List existing projects | Unsupported. | Sign-in does not share projects. No third-party Claude project list is used. |
| Create projects | Unsupported. | No documented third-party Claude project creation path is used. |
| List conversations | Unsupported. | Sign-in does not share chats. |
| Open existing conversations | Officially supported as a deep link. User-assisted to obtain the id. | `claude://claude.ai/chat/<uuid>` is documented. A pasted UUID is required. |
| Create conversations | Officially supported as a deep link. | `claude://claude.ai/new` can open a new chat. ContextBridge does not pass a prompt that would send. |
| Transfer messages | User-assisted. | Clipboard import and copy work. Claude Desktop is outside the current ChatGPT–Cursor transfer buttons. |
| Retrieve completed responses | Unknown for the current installed probe. | The installed Accessibility probe does not include the Claude bundle. |
| Access project context | Experimentally verified through MCP. | Authorized Claude Desktop retrieval was observed on 2026-12-18. |
| Connect to a local MCP server | Officially supported. Experimentally verified. | Claude Desktop documents local MCP servers and desktop extensions. A handshake is not retrieval. |
| Control the native application | Officially supported for documented deep links. Requires native application permissions for window reading. | ContextBridge can open Claude Desktop. Everyday ChatGPT–Cursor orchestration does not expand to Claude in this milestone. |

Legitimate alternatives investigated: Sign in with Claude identity, documented `claude://` links, local MCP, and clipboard. Reading `~/.claude` or Claude Desktop credentials was refused.

## Grok

Primary sources:

- [Download Grok](https://grok.com/product/download)
- [Remote MCP tools](https://docs.x.ai/developers/tools/remote-mcp)
- [Grok Build OAuth applications](https://docs.grok.com/build/agents-window/security/oauth-applications)

The official download page lists Grok for the web, iOS, and Android. Desktop downloads listed there are Grok Bot and Grok Build. Grok Bot is a different product from consumer Grok chat. Grok Build is the localized Cursor application on this Mac, covered under Cursor. No official consumer Grok chat Mac app was found in `/Applications`. This study did not find a public self-service OAuth registration for third-party apps that authenticate a consumer Grok account. Reusing a Grok CLI client id is not a legitimate ContextBridge path. Remote MCP is an API-key Responses API feature. That path requires additional API billing and would make ContextBridge an inference client, which this product refuses.

| Capability | Status | Evidence and limitation |
| --- | --- | --- |
| Authenticate an existing consumer account | Unsupported. | No public third-party consumer Grok OAuth registration was found. CLI credentials are not reused. |
| Use an existing subscription | Unsupported. | Consumer Grok chat subscription is not exposed to ContextBridge. API usage is separate billing. |
| Retrieve account identity | Unsupported. | No authorized identity flow is available to ContextBridge. |
| Retrieve subscription information | Unsupported. | No authorized subscription API is available to ContextBridge. |
| List existing projects | Unsupported. | Consumer Grok chat has no documented third-party project list for ContextBridge. |
| Create projects | Unsupported. | Same limitation. |
| List conversations | Unsupported. | No documented third-party conversation list. |
| Open existing conversations | Unknown for a native Mac chat app. User-assisted on the web only as a person-opened page. | No official consumer Grok chat Mac app was found. ContextBridge does not scrape grok.com. |
| Create conversations | Unsupported for ContextBridge. | ContextBridge does not create Grok chats through a private API. |
| Transfer messages | User-assisted clipboard only, if the person copies text. | No native Grok chat adapter is implemented. |
| Retrieve completed responses | Unsupported. | No native Grok chat window adapter is implemented. |
| Access project context | Unsupported for consumer Grok. | No Grok MCP client id is registered in ContextBridge. |
| Connect to a local MCP server | Requires additional API billing for the documented remote MCP path. Unsupported as a local consumer-app connection. | Official remote MCP uses the Responses API, HTTPS, and an API key. stdio is not that path. |
| Control the native application | Unsupported. | No official consumer Grok chat Mac app is installed. Grok Bot is not treated as Grok chat. |

Legitimate alternatives investigated: official download surfaces, documented remote MCP, and the distinction between Grok chat, Grok Bot, and Grok Build. Undocumented CLI tokens and private APIs were refused.

## Cross-provider conclusion

| Question | ChatGPT | Cursor | Claude | Grok |
| --- | --- | --- | --- | --- |
| Official third-party account sign-in exists | Yes, partner or open-source paths | Partner OAuth only | Yes, beta, registered apps | No public consumer path found |
| ContextBridge can offer Connect Account today | No | No | No | No |
| Sign-in would grant conversations | No | Not available | No | Not available |
| Native application connection is the honest path | Yes | Yes | Yes, researched | No consumer Mac chat app |
| Local MCP without extra model billing | Partner-only on desktop | Yes | Yes | No |
| Accessibility is one mechanism, not the architecture | Yes | Yes | Yes | Not applicable |

The strongest legitimate ChatGPT and Cursor mechanisms remain native application detection, documented deep links, user-assisted project association, MCP where the application can call a local server, clipboard transfer, and Accessibility when the person grants it. Account authentication stays disconnected until a provider offers ContextBridge a registered, documented flow.
