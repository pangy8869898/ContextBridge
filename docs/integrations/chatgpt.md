# ChatGPT

Client id `chatgpt`. There are two Mac apps, and they are separate bundles:

- **ChatGPT**, `com.openai.codex`. This is the newer app. It shares its MCP configuration (`~/.codex/config.toml`) with Codex.
- **ChatGPT Classic**, `com.openai.chat`.

The chatgpt.com website cannot reach `127.0.0.1`, so it cannot use the local Core.

Status: no ChatGPT tool call has been observed. On 2026-12-21, Continue opened ChatGPT and copied the approved records. The text was not inserted, and Send was not pressed. Later the same day, ChatGPT generated a development prompt and ContextBridge stored it. Send to ChatGPT stored a Cursor execution report and copied it because Accessibility was `permission_required`. The ChatGPT composer was not changed. A trusted live check of the ContextBridge insertion code then activated ChatGPT, preserved an unsent draft, inserted multiline and long messages, and independently verified the composer contents. An incorrect or unbound conversation was refused. Later the same day, a trusted live check captured the latest completed ChatGPT response, and a Cursor report was inserted back into that conversation. Send was not pressed. See the [capability matrix](capability-matrix.md).

## Clipboard (works today)

1. Copy text from ChatGPT yourself.
2. In the ContextBridge macOS app, choose the project, open Capture, and choose **Import clipboard into this project**. The app reads the clipboard once, when you press the button. It never watches the clipboard.
3. To send context to ChatGPT, choose ChatGPT on Work and press Continue. Continue authorizes the selected memory if needed, copies the approved text, and opens ChatGPT. **Copy approved text** remains available while that session is active. Paste it and press Send yourself. Copied is not inserted, inserted is not submitted, and neither one is retrieval.

## MCP (in progress)

Official ChatGPT documentation distinguishes three surfaces:

- **ChatGPT on the web.** Custom MCP servers must be remote HTTPS endpoints, or reached through Secure MCP Tunnel. A local `127.0.0.1` server is not connected directly. See [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).
- **ChatGPT desktop app.** Desktop-only plugins can run a local stdio MCP server, but local MCP submissions are limited to approved partners. See [Submit desktop-only plugins](https://developers.openai.com/plugins/deploy/desktop-only).
- **ChatGPT Classic.** No documented local MCP configuration has been verified here.

The newer ChatGPT Mac app has also been observed to share Codex configuration. A local stdio entry would start the same proxy:

```toml
[mcp_servers.contextbridge]
command = "<absolute path to node>"
args = ["<installed-runtime>/packages/core/dist/cli.js", "mcp-stdio", "--token-file", "<home>/.contextbridge/config/chatgpt-mcp.env"]
```

Create the credential with `mcp-client create --client chatgpt …`. ContextBridge does not write `~/.codex/config.toml`, does not submit a plugin, and does not open a tunnel. Clipboard import and copy remain the supported fallback until a real ChatGPT tool call is observed.

**Blocker.** No ChatGPT tool call has been recorded, so neither retrieval nor drafts are verified. Editing ChatGPT or Codex configuration needs the person's approval.

## Conversations

- **Projects.** ChatGPT has native Projects. Official commands document conversation and local-workspace links, plus an Open project picker shortcut. They do not document a ChatGPT Project deep link. `codex://space` opens a Space page, not a Project. On 2026-12-22 the installed ChatGPT app exposed a Projects section, an Add new project control, and a Create project dialog with a project name, source folders, and a project device. The dialog was closed without creating a project. A sidebar project name is not a project id. ContextBridge can open that dialog and fill the name when Accessibility is trusted. It does not press Create project. A stored association remains `name:<exact name>`. Opening a chat is not creating a ChatGPT project.
- **New chat.** ChatGPT.app documents `codex://threads/new`. It has no title parameter. The macOS app opens a new chat only if no link is saved for the project.
- **Reopen.** `codex://threads/<thread-id>` reopens a chat. Copy the link with `Cmd+Option+L` and paste it into ContextBridge to store a binding. Reopening has not been live-tested. On 2026-12-21 an open ChatGPT conversation still exposed `app://-/index.html` and no thread id. Accessibility identifiers were React ids, not thread ids. A window title is not a conversation id. When a conversation id is stored, insertion refuses unless that thread id can be verified. When no thread id is visible, Return to ChatGPT uses a content fallback and checks that the originating ChatGPT response, including a distinct ending when one exists, is still visible. That fallback is not a conversation identifier. If the originating conversation cannot be verified, automatic insertion is refused. Open ChatGPT reopens a linked conversation first. If only a project name is stored, ContextBridge activates ChatGPT and, when Accessibility is trusted, presses an exact visible match for that name. A press is not proof that the project opened.
- **Latest response.** When ChatGPT is frontmost and Accessibility is trusted, the latest completed reply exposes a Copy control after `ChatGPT said:`. Pressing that control copied the exact 1213-character development prompt. Reconstructing the same reply from static texts was not exact. Send was not pressed. ContextBridge restores the previous clipboard after reading the copied response.
- **Classic.** ChatGPT Classic's `chatgpt://` scheme has no documented thread route.

## Browser experiment

`experiments/browser-compatibility` holds fixture-level page extraction and composer checks for chatgpt.com. They have not been run on a live tab, use no private API, and are not imported by the Core.
