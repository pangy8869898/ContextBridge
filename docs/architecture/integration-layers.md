# Integration layers

ContextBridge separates account identity from native application control, project association, and shared context. Accessibility is one native mechanism. It is not the whole architecture.

Account authentication and native application connection are different states. A running application is not a connected account. An authenticated account would still need separate authorization for projects, conversations, subscription benefits, and native controls.

## Account and Identity Layer

Declared in `packages/core/src/account-capabilities.ts` and shown on the Connections page.

This layer records whether a provider offers a legitimate third-party authentication flow, whether ContextBridge can use it today, and which authorizations that flow would actually grant. It does not read another application's cookies, Keychain items, or CLI credentials. It does not display an unverified identity or subscription.

Official third-party sign-in, where it exists, is unavailable to this unregistered application. Native account session verification is separate. When Accessibility is trusted, ContextBridge inspects native menus and sign-in controls. It reports Signed in only from a reliable native indicator. It does not read cookies, tokens, or another application's credential store. The Connections page offers a native application connection instead of a fake login button.

## Native Application Adapter Layer

Implemented by application detection, documented deep links, and authorized Accessibility interactions in the macOS app.

This layer detects ChatGPT, Cursor, and Claude Desktop, opens those applications, and uses documented links such as `codex://threads/<id>` and Cursor folder open. Accessibility is requested only when a transfer needs to read or insert text. The layer never presses Send.

## Project Orchestration Layer

Implemented by ContextBridge projects, ChatGPT project-name associations, ChatGPT conversation links, Cursor folder associations, and project switching.

A ContextBridge project is not a ChatGPT project, a ChatGPT conversation, a Cursor workspace, or a Cursor Agent conversation. Those associations stay separate. Everyday project creation does not repeat one-time account or permission setup.

## Shared Context Layer

Implemented by the Core store, MCP, task handoffs, approval, provenance, and session authorization.

Local memory stays on the Mac. An application reads approved records only through an authorized session or an explicit clipboard action. Retrieval is recorded only after the application calls a ContextBridge tool. Copied is not inserted, inserted is not submitted, and neither one is retrieval.

## What this split changes

The project window shows concise statuses and disables a transfer when Accessibility or a selected project is missing. Connection cards, capability limits, and diagnostics stay on Connections or in Settings. Native ChatGPT and Cursor orchestration continues through the strongest legitimate mechanism available, without simulating an account session that was not observed.
