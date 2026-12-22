import AppKit
import Foundation

enum NativeAppKind {
  case chatgpt
  case cursor
}

struct NativeAppStatus: Equatable {
  let name: String
  let state: String
  let detail: String
}

enum NativePresence {
  static func status(kind: NativeAppKind, accessibilityTrusted: Bool, projectSelected: Bool) -> NativeAppStatus {
    let name = kind == .chatgpt ? "ChatGPT" : "Cursor"
    if !isInstalled(kind) {
      return NativeAppStatus(name: name, state: "Not installed", detail: "Install \(name) to use it with this project.")
    }
    if !accessibilityTrusted {
      return NativeAppStatus(
        name: name,
        state: "Permission required",
        detail: "Accessibility is required before a transfer can be verified."
      )
    }
    if !isRunning(kind) {
      return NativeAppStatus(name: name, state: "Installed", detail: "\(name) is installed and not running.")
    }
    if projectSelected {
      return NativeAppStatus(
        name: name,
        state: "Ready for transfer",
        detail: "\(name) is running. A running application is not a connection."
      )
    }
    return NativeAppStatus(
      name: name,
      state: "Running",
      detail: "\(name) is running. Select a project before transferring. A running application is not a connection."
    )
  }

  static func isInstalled(_ kind: NativeAppKind) -> Bool {
    switch kind {
    case .chatgpt:
      return exists("/Applications/ChatGPT.app")
        || exists("/Applications/ChatGPT Classic.app")
        || applicationURL("com.openai.codex") != nil
        || applicationURL("com.openai.chat") != nil
    case .cursor:
      return exists("/Applications/Cursor.app")
        || applicationURL("com.todesktop.230313mzl4w4u92") != nil
    }
  }

  static func isRunning(_ kind: NativeAppKind) -> Bool {
    let ids: Set<String>
    switch kind {
    case .chatgpt:
      ids = ["com.openai.codex", "com.openai.chat"]
    case .cursor:
      ids = ["com.todesktop.230313mzl4w4u92"]
    }
    return NSWorkspace.shared.runningApplications.contains { app in
      guard let id = app.bundleIdentifier else { return false }
      return ids.contains(id)
    }
  }

  private static func exists(_ path: String) -> Bool {
    FileManager.default.fileExists(atPath: path)
  }

  private static func applicationURL(_ bundleId: String) -> URL? {
    NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleId)
  }
}

enum ProductCopy {
  static func appName(_ clientId: String) -> String {
    switch clientId {
    case "chatgpt": return "ChatGPT"
    case "cursor": return "Cursor"
    case "claude-desktop": return "Claude Desktop"
    case "grok": return "Grok"
    default: return clientId
    }
  }

  static func transferStatus(_ task: HandoffRow) -> String {
    switch task.lifecycle ?? task.status {
    case "completed": return "Completed"
    case "cancelled": return "Cancelled"
    case "failed": return "Not inserted"
    case "awaiting_execution": return task.status == "inserted" ? "Waiting in Cursor" : "Copied, not inserted"
    case "result_captured": return "Report captured"
    case "result_returned": return task.resultDeliveryStatus == "inserted" ? "Returned" : "Copied, not inserted"
    case "delivered": return task.status == "inserted" ? "Inserted" : "Copied, not inserted"
    case "created": return "Started"
    case "inserted": return "Inserted"
    case "copied": return "Copied, not inserted"
    case "saved": return "Saved"
    default: return "In progress"
    }
  }

  static func preview(_ text: String, limit: Int = 140) -> String {
    let collapsed = text.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
      .trimmingCharacters(in: .whitespacesAndNewlines)
    if collapsed.count <= limit { return collapsed }
    let end = collapsed.index(collapsed.startIndex, offsetBy: limit)
    return String(collapsed[..<end]) + "…"
  }

  static func timestamp(_ raw: String?) -> String {
    guard let raw, !raw.isEmpty else { return "" }
    let iso = ISO8601DateFormatter()
    iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let date = iso.date(from: raw) ?? ISO8601DateFormatter().date(from: raw)
    guard let date else { return raw }
    let formatter = DateFormatter()
    formatter.dateStyle = .medium
    formatter.timeStyle = .short
    return formatter.string(from: date)
  }
}
