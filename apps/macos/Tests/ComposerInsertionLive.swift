import AppKit
import ApplicationServices
import Foundation

/// Live composer checks against the installed ChatGPT and Cursor apps.
/// Restores each composer. Never presses Send, Submit, Create Chat, or Return.

@main
enum ComposerInsertionLive {
  static func main() {
    guard CommandLine.arguments.contains("--live") else {
      fputs("composer-insertion-live: pass --live to run against ChatGPT and Cursor\n", stderr)
      exit(2)
    }
    guard AXIsProcessTrusted() else {
      fail("Accessibility is not trusted for this live check.")
    }
    setbuf(stdout, nil)
    setbuf(stderr, nil)

    var failures: [String] = []
    failures.append(contentsOf: runDestination(.chatgpt))
    failures.append(contentsOf: runDestination(.cursor))
    failures.append(contentsOf: runDestination(.chatgpt))
    failures.append(contentsOf: refuseIncorrectConversation())
    failures.append(contentsOf: refuseUnboundConversation())
    failures.append(contentsOf: refuseEmptyInsert(.chatgpt))
    failures.append(contentsOf: refuseEmptyInsert(.cursor))
    failures.append(contentsOf: refuseCursorConversationRequirement())

    restoreOriginal(.chatgpt)
    restoreOriginal(.cursor)

    if failures.isEmpty {
      print("composer-insertion-live-ok")
      return
    }
    for failure in failures {
      fputs("composer-insertion-live-failed: \(failure)\n", stderr)
    }
    exit(1)
  }

  static func runDestination(_ destination: ComposerDestination) -> [String] {
    var failures: [String] = []
    activate(destination)
    var original: String?
    for _ in 0..<10 {
      original = ComposerInsertion.readComposer(destination: destination)
      if original != nil { break }
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
    guard let original else {
      return ["\(destination.rawValue): composer could not be read"]
    }
    if isProbeLeftover(original) {
      _ = setComposer(destination, "")
    } else if !ComposerDraft.isPlaceholder(destination, original) {
      return ["\(destination.rawValue): existing user draft was left untouched"]
    }

    let marker = "CB-LIVE-\(destination.rawValue)-multiline\nsecond line café 你好"
    switch ComposerInsertion.insert(destination: destination, text: marker) {
    case .inserted:
      if let observed = ComposerInsertion.readComposer(destination: destination),
         ComposerDraft.verify(draftBefore: "", incoming: marker, observed: observed)
      {
        print("\(destination.rawValue) multiline verified")
      } else {
        failures.append("\(destination.rawValue): multiline insert was not independently verified")
      }
    case .refused(let reason):
      failures.append("\(destination.rawValue): multiline insert refused: \(reason)")
    }

    let draft = "CB-LIVE-\(destination.rawValue)-draft"
    _ = setComposer(destination, draft)
    for _ in 0..<8 {
      if (ComposerInsertion.readComposer(destination: destination) ?? "").contains(draft) { break }
      RunLoop.current.run(until: Date().addingTimeInterval(0.12))
    }
    let incoming = "CB-LIVE-\(destination.rawValue)-after-draft"
    switch ComposerInsertion.insert(destination: destination, text: incoming) {
    case .inserted:
      if let observed = ComposerInsertion.readComposer(destination: destination),
         ComposerDraft.verify(draftBefore: draft, incoming: incoming, observed: observed),
         observed.contains(draft)
      {
        print("\(destination.rawValue) draft preserved")
      } else {
        failures.append("\(destination.rawValue): existing draft was not preserved")
      }
    case .refused(let reason):
      failures.append("\(destination.rawValue): draft insert refused: \(reason)")
    }

    _ = setComposer(destination, "")
    let long = String(repeating: "CB-LONG-\(destination.rawValue)-", count: 250)
    switch ComposerInsertion.insert(destination: destination, text: long) {
    case .inserted:
      if let observed = ComposerInsertion.readComposer(destination: destination),
         ComposerDraft.verify(draftBefore: "", incoming: long, observed: observed)
      {
        print("\(destination.rawValue) long message verified")
      } else {
        failures.append("\(destination.rawValue): long message was not independently verified")
      }
    case .refused(let reason):
      failures.append("\(destination.rawValue): long insert refused: \(reason)")
    }

    let restore = isProbeLeftover(original) || ComposerDraft.isPlaceholder(destination, original) ? "" : original
    _ = setComposer(destination, restore)
    return failures
  }

  static func refuseIncorrectConversation() -> [String] {
    let before = ComposerInsertion.readComposer(destination: .chatgpt) ?? ""
    switch ComposerInsertion.insert(
      destination: .chatgpt,
      text: "CB-LIVE-wrong-conversation",
      conversationId: "thread-does-not-exist",
      requireConversation: true
    ) {
    case .inserted:
      _ = setComposer(.chatgpt, before)
      return ["chatgpt: incorrect conversation was accepted"]
    case .refused(let reason):
      let after = ComposerInsertion.readComposer(destination: .chatgpt) ?? ""
      if after != before && !ComposerDraft.isPlaceholder(.chatgpt, after) && after.contains("CB-LIVE-wrong-conversation") {
        _ = setComposer(.chatgpt, before)
        return ["chatgpt: incorrect conversation changed the composer"]
      }
      if reason.contains("conversation") {
        print("chatgpt incorrect conversation refused")
        return []
      }
      return ["chatgpt: incorrect conversation refused for the wrong reason: \(reason)"]
    }
  }

  static func refuseUnboundConversation() -> [String] {
    let before = ComposerInsertion.readComposer(destination: .chatgpt) ?? ""
    switch ComposerInsertion.insert(
      destination: .chatgpt,
      text: "CB-LIVE-unbound-conversation",
      conversationId: nil,
      requireConversation: true
    ) {
    case .inserted:
      _ = setComposer(.chatgpt, before)
      return ["chatgpt: unbound conversation was accepted"]
    case .refused(let reason):
      let after = ComposerInsertion.readComposer(destination: .chatgpt) ?? ""
      if after.contains("CB-LIVE-unbound-conversation") {
        _ = setComposer(.chatgpt, before)
        return ["chatgpt: unbound conversation changed the composer"]
      }
      if reason.contains("conversation") || reason.contains("bound") {
        print("chatgpt unbound conversation refused")
        return []
      }
      return ["chatgpt: unbound conversation refused for the wrong reason: \(reason)"]
    }
  }

  static func refuseEmptyInsert(_ destination: ComposerDestination) -> [String] {
    let before = ComposerInsertion.readComposer(destination: destination) ?? ""
    switch ComposerInsertion.insert(destination: destination, text: "") {
    case .inserted:
      return ["\(destination.rawValue): empty insert was accepted"]
    case .refused:
      let after = ComposerInsertion.readComposer(destination: destination) ?? ""
      if after != before && !ComposerDraft.isPlaceholder(destination, after) && !ComposerDraft.isPlaceholder(destination, before) {
        return ["\(destination.rawValue): empty insert changed the composer"]
      }
      print("\(destination.rawValue) empty insert refused")
      return []
    }
  }

  static func refuseCursorConversationRequirement() -> [String] {
    let before = ComposerInsertion.readComposer(destination: .cursor) ?? ""
    switch ComposerInsertion.insert(
      destination: .cursor,
      text: "CB-LIVE-cursor-conversation",
      conversationId: "cursor-chat",
      requireConversation: true
    ) {
    case .inserted:
      _ = setComposer(.cursor, before)
      return ["cursor: conversation requirement was accepted"]
    case .refused(let reason):
      let after = ComposerInsertion.readComposer(destination: .cursor) ?? ""
      if after.contains("CB-LIVE-cursor-conversation") {
        _ = setComposer(.cursor, before)
        return ["cursor: conversation requirement changed the composer"]
      }
      if reason.contains("conversation") {
        print("cursor conversation requirement refused")
        return []
      }
      return ["cursor: conversation requirement refused for the wrong reason: \(reason)"]
    }
  }

  static func restoreOriginal(_ destination: ComposerDestination) {
    guard let current = ComposerInsertion.readComposer(destination: destination) else { return }
    if isProbeLeftover(current) {
      _ = setComposer(destination, "")
    }
  }

  static func isProbeLeftover(_ value: String) -> Bool {
    value.contains("CB-LIVE-") || value.contains("CB-LONG-") || value.contains("CB-DEBUG-")
  }

  static func activate(_ destination: ComposerDestination) {
    let bundle = destination == .chatgpt ? "com.openai.codex" : "com.todesktop.230313mzl4w4u92"
    let path = destination == .chatgpt ? "/Applications/ChatGPT.app" : "/Applications/Cursor.app"
    NSWorkspace.shared.open(URL(fileURLWithPath: path))
    NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundle })?.activate()
    for _ in 0..<30 {
      RunLoop.current.run(until: Date().addingTimeInterval(0.05))
      let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundle })
      if NSWorkspace.shared.frontmostApplication?.bundleIdentifier == bundle { return }
      if NSWorkspace.shared.menuBarOwningApplication?.bundleIdentifier == bundle { return }
      NSWorkspace.shared.open(URL(fileURLWithPath: path))
      app?.activate()
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
    }
  }

  static func setComposer(_ destination: ComposerDestination, _ text: String) -> Bool {
    activate(destination)
    let bundle = destination == .chatgpt ? "com.openai.codex" : "com.todesktop.230313mzl4w4u92"
    guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundle })
    else { return false }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    if destination == .cursor {
      _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }
    var focused: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
       let focused
    {
      let element = focused as! AXUIElement
      if ComposerInsertion.isComposer(element, destination: destination) {
        return AXUIElementSetAttributeValue(element, kAXValueAttribute as CFString, text as CFTypeRef) == .success
      }
    }
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return false }
    for window in windows {
      var seen = 0
      if let composer = findComposer(window, destination: destination, depth: 0, seen: &seen) {
        return AXUIElementSetAttributeValue(composer, kAXValueAttribute as CFString, text as CFTypeRef) == .success
      }
    }
    return false
  }

  static func findComposer(_ element: AXUIElement, destination: ComposerDestination, depth: Int, seen: inout Int) -> AXUIElement? {
    if depth > ComposerInsertion.maxDepth || seen > ComposerInsertion.maxNodes { return nil }
    seen += 1
    if ComposerInsertion.isComposer(element, destination: destination) { return element }
    var children: [AXUIElement] = []
    for attribute in [kAXChildrenAttribute as String, "AXChildrenInNavigationOrder"] {
      var childrenValue: AnyObject?
      guard AXUIElementCopyAttributeValue(element, attribute as CFString, &childrenValue) == .success,
            let items = childrenValue as? [AXUIElement]
      else { continue }
      for child in items where !children.contains(where: { CFEqual($0, child) }) {
        children.append(child)
      }
    }
    for child in children {
      if let found = findComposer(child, destination: destination, depth: depth + 1, seen: &seen) { return found }
    }
    return nil
  }

  static func fail(_ message: String) -> Never {
    fputs("composer-insertion-live-failed: \(message)\n", stderr)
    exit(1)
  }
}
