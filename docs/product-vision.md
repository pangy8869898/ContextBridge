# Product vision

ContextBridge is a local macOS layer for context the person already produced in AI apps they pay for. The person selects a project, chooses ChatGPT or Cursor, and continues in that app. ContextBridge does not replace those apps, call a model, or pick a model.

Cursor is the client application. Grok, GPT, Claude, or Gemini may be the model inside Cursor. ContextBridge does not integrate a model API for any of them.

## Implemented

Packets, privacy review, explicit client approval, loopback MCP, and the dashboard handoff page are the current store and the current way to approve text. A packet records the source client, messages, and SHA-256. It does not record a model id unless that id was part of the text the person stored.

## Planned

A native SwiftUI window on the same Core. Project sessions with the states idle, project selected, client selected, context reviewed, active, closed, expired, and revoked. Opening an AI app or opening ContextBridge does not activate a session. Summaries exist only when the person imports text an AI app already wrote and then approves it. Semantic search is not part of the product.
