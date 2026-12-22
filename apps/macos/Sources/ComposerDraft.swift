import Foundation

enum ComposerDestination: String {
  case chatgpt
  case cursor
}

/// Pure composer rules. These do not touch Accessibility, the clipboard, or Send.
enum ComposerDraft {
  static let chatgptPlaceholders = ["Ask ChatGPT", "Ask anything", "Ask anything…"]
  static let cursorPlaceholders = [
    "Send follow-up",
    "Plan, search, build anything",
    "Plan, search, build anything…",
  ]

  static func isPlaceholder(_ destination: ComposerDestination, _ value: String) -> Bool {
    let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty { return true }
    switch destination {
    case .chatgpt:
      if chatgptPlaceholders.contains(trimmed) { return true }
      return trimmed.hasPrefix("Message ")
    case .cursor:
      return cursorPlaceholders.contains(trimmed)
    }
  }

  static func draft(from value: String, destination: ComposerDestination) -> String {
    isPlaceholder(destination, value) ? "" : value
  }

  static func merged(draft: String, incoming: String) -> String {
    if incoming.isEmpty { return draft }
    if draft.isEmpty { return incoming }
    if draft == incoming { return draft }
    let expected = draft.hasSuffix("\n") ? draft + incoming : draft + "\n" + incoming
    if draft.hasSuffix(incoming) && (draft == incoming || draft.hasSuffix("\n" + incoming)) {
      return draft
    }
    return expected
  }

  /// ChatGPT and Cursor drop exactly one trailing newline in Accessibility readback.
  /// A blank line (`\n\n`) is preserved.
  static func matchesReadback(expected: String, observed: String) -> Bool {
    if observed == expected { return true }
    if expected.hasSuffix("\n"), !expected.hasSuffix("\n\n"), observed == String(expected.dropLast()) {
      return true
    }
    return false
  }

  static func draftPreserved(draftBefore: String, observed: String) -> Bool {
    if draftBefore.isEmpty { return true }
    if observed.hasPrefix(draftBefore) { return true }
    if draftBefore.hasSuffix("\n"), !draftBefore.hasSuffix("\n\n") {
      return observed.hasPrefix(String(draftBefore.dropLast()))
    }
    return false
  }

  static func verify(draftBefore: String, incoming: String, observed: String) -> Bool {
    let expected = merged(draft: draftBefore, incoming: incoming)
    guard matchesReadback(expected: expected, observed: observed) else { return false }
    guard draftPreserved(draftBefore: draftBefore, observed: observed) else { return false }
    if incoming.isEmpty { return true }
    if observed.contains(incoming) { return true }
    if incoming.hasSuffix("\n"), !incoming.hasSuffix("\n\n") {
      return observed.contains(String(incoming.dropLast()))
    }
    return false
  }

  static func conversationIdVisible(in attributes: [String], conversationId: String) -> Bool {
    let id = conversationId.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !id.isEmpty else { return false }
    for value in attributes {
      if value.contains("codex://threads/\(id)") { return true }
      if value.contains("/c/\(id)") { return true }
      if value.contains("chatgpt.com/c/\(id)") || value.contains("chat.openai.com/c/\(id)") { return true }
      if value == id { return true }
    }
    return false
  }
}
