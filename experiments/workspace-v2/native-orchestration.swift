import AppKit
import Foundation

let wanted: [(String, [String])] = [
  ("chatgpt", ["com.openai.codex", "com.openai.chat"]),
  ("cursor", ["com.todesktop.230313mzl4w4u92"]),
  ("claude-desktop", ["com.anthropic.claudefordesktop"]),
  ("grok-bot", ["com.anysphere.sand"]),
]

let running = NSWorkspace.shared.runningApplications
var report: [String] = []
for (name, ids) in wanted {
  let match = running.first { app in
    guard let id = app.bundleIdentifier else { return false }
    return ids.contains(id)
  }
  if let match, let id = match.bundleIdentifier {
    report.append("\(name)=running bundle=\(id) pid=\(match.processIdentifier)")
  } else {
    report.append("\(name)=not-running")
  }
}
report.append("embed-native-window=unsupported")
report.append("grok-chat-mac-app=not-used")
print(report.joined(separator: "\n"))
