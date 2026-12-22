import Foundation

struct ConversationIdentity: Equatable {
  let clientId: String
  let conversationId: String
  let source: String
}

enum ConversationIdentityParser {
  static func parse(clientId: String, raw: String) -> ConversationIdentity? {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return nil }
    switch clientId {
    case "chatgpt":
      return chatgpt(trimmed)
    case "grok":
      return grok(trimmed)
    case "claude-desktop":
      return claude(trimmed)
    default:
      return nil
    }
  }

  static func fromWindowTitle(_ title: String) -> ConversationIdentity? {
    _ = title
    return nil
  }

  private static func chatgpt(_ raw: String) -> ConversationIdentity? {
    if raw.hasPrefix("codex://"), let url = URL(string: raw), url.host == "threads" {
      let thread = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
      if thread.isEmpty || thread == "new" || thread.contains("/") { return nil }
      return ConversationIdentity(clientId: "chatgpt", conversationId: thread, source: "codex-thread-link")
    }
    guard let url = URL(string: raw), url.scheme == "https" else { return nil }
    let host = url.host?.lowercased()
    guard host == "chatgpt.com" || host == "chat.openai.com" else { return nil }
    let parts = url.path.split(separator: "/").map(String.init)
    guard let index = parts.lastIndex(of: "c"), index + 1 < parts.count else { return nil }
    let thread = parts[index + 1]
    if thread.isEmpty || thread == "new" { return nil }
    return ConversationIdentity(clientId: "chatgpt", conversationId: thread, source: "chatgpt-url")
  }

  private static func grok(_ raw: String) -> ConversationIdentity? {
    guard let url = URL(string: raw), url.scheme == "https", url.host?.lowercased() == "grok.com" else { return nil }
    let parts = url.path.split(separator: "/").map(String.init)
    guard let index = parts.firstIndex(where: { $0 == "chat" || $0 == "c" }), index + 1 < parts.count else { return nil }
    let id = parts[index + 1]
    if id.isEmpty { return nil }
    return ConversationIdentity(clientId: "grok", conversationId: id, source: "grok-url")
  }

  private static func claude(_ raw: String) -> ConversationIdentity? {
    guard let url = URL(string: raw) else { return nil }
    let host = url.host?.lowercased()
    let scheme = url.scheme?.lowercased()
    let allowed = (scheme == "claude" && host == "claude.ai") || (scheme == "https" && host == "claude.ai")
    guard allowed else { return nil }
    let parts = url.path.split(separator: "/").map(String.init)
    guard parts.count == 2, parts[0] == "chat" else { return nil }
    return ConversationIdentity(clientId: "claude-desktop", conversationId: parts[1].lowercased(), source: "claude-url")
  }
}
