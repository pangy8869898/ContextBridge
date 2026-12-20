# Product vision

**Choose your AI. Take your context with you.**

_Your subscriptions. Your models. Your memory._

ContextBridge is a local-first, model-independent context layer. It lets a person carry authorized project memory across the AI applications they already use, such as ChatGPT, Claude Desktop, and Cursor. It is not a chat interface, a model aggregator, or a model router. It runs no model, stores no AI account credential, and needs no API key.

This page separates direction from delivery. What works today is in the [capability matrix](../integrations/capability-matrix.md).

## The problem

Each AI application keeps its own history. A decision made in one chat does not reach the next tool, so people re-explain the project, paste context by hand, and lose track of what was agreed. The more tools a person uses, the larger that friction becomes.

## Themes

| Theme                 | What it means for ContextBridge                                                                                                                                              | Today                                                                                                                                                                                                                                             |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Great Convergence** | AI platforms keep their context separate. ContextBridge is one step toward breaking down those barriers, so independent applications can share what a person has authorized. | One local store and one MCP endpoint serve several applications.                                                                                                                                                                                  |
| **AI Taste**          | People should choose the application and model that fit their task, and keep their existing subscriptions and familiar interfaces.                                           | ContextBridge never selects or calls a model. Applications are identified by client id, and a model name is optional metadata.                                                                                                                    |
| **Agent Memory**      | Project memory should not be locked inside one application. It is project-scoped and portable.                                                                               | Approved memory records live in SQLite on the person's Mac, with keyword search. Claude Desktop retrieved them live on a local build. The committed client list does not yet include `claude-desktop`. Cross-application transfer is in progress. |
| **Agent Governance**  | The person decides what is shared, which application receives it, and when access ends.                                                                                      | Drafts need approval. Context sessions are scoped to one project and one application, expire, and can be closed or revoked. Credentials are per application and revocable.                                                                        |
| **Deployment Gap**    | Switching tools should not mean re-explaining the project.                                                                                                                   | Clipboard import and export work. MCP retrieval removes the paste step where an application supports MCP.                                                                                                                                         |
| **Agentic Teams**     | _Future direction._ Independent AI systems could work from shared task context while keeping their own strengths.                                                            | Not implemented. ContextBridge does not run, schedule, or coordinate agents.                                                                                                                                                                      |

## Principles

- **Local-first.** Data stays in `~/.contextbridge` on the person's Mac. The Core listens on `127.0.0.1` only. No cloud service is required.
- **Model-independent.** No LLM SDK, embedding library, vector database, or provider API client. A repository test enforces this.
- **Human-controlled sharing.** Nothing is shared without an explicit approval, and every grant can be ended.
- **Evidence over claims.** A running process, a configured server, or a file hash is reported as exactly that. It is not reported as an application having read the context.

## Out of scope

- Hosting or routing models, or comparing model output.
- Reading another product's private API, cookies, or session files.
- Pressing Send, or submitting a prompt on the person's behalf.
- Automatic synchronization of chat history between applications.
- Summaries generated by ContextBridge. A summary exists only if the person imports text an application already wrote and approves it.
