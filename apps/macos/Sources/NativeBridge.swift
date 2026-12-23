import AppKit
import ApplicationServices
import Foundation

enum InsertResult {
  case inserted
  case refused(String)
}

enum NativeBridge {
  static let chatgptBundles = ["com.openai.codex", "com.openai.chat"]
  static let cursorBundles = ["com.todesktop.230313mzl4w4u92"]
  static let cursorDeeplinkLimit = 10_000
  static let chatgptComposerNames = ["Ask ChatGPT", "Ask anything", "Ask anything…"]
  static let cursorComposerHints = ["Send follow-up", "Plan, search, build anything", "Plan, search, build anything…"]

  static func selectedText() -> String? {
    let system = AXUIElementCreateSystemWide()
    var focused: AnyObject?
    guard AXUIElementCopyAttributeValue(system, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
          let focused
    else { return nil }
    let element = focused as! AXUIElement
    if let selected = copyString(element, kAXSelectedTextAttribute as String), !selected.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      return selected
    }
    return nil
  }

  static func clipboardText() -> String? {
    let text = NSPasteboard.general.string(forType: .string)?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    return (text?.isEmpty == false) ? text : nil
  }

  static func frontmostBundleId() -> String? {
    NSWorkspace.shared.frontmostApplication?.bundleIdentifier
      ?? NSWorkspace.shared.menuBarOwningApplication?.bundleIdentifier
  }

  static func sourceClient(for bundleId: String?) -> String? {
    guard let bundleId else { return nil }
    if chatgptBundles.contains(bundleId) { return "chatgpt" }
    if cursorBundles.contains(bundleId) { return "cursor" }
    return nil
  }

  static func preferredBundles(_ bundleIds: [String]) -> [String] {
    if bundleIds.contains("com.openai.codex") || bundleIds.contains("com.openai.chat") {
      let running = Set(NSWorkspace.shared.runningApplications.compactMap(\.bundleIdentifier))
      if running.contains("com.openai.codex") { return ["com.openai.codex"] }
      if NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.openai.codex") != nil {
        return ["com.openai.codex"]
      }
      if running.contains("com.openai.chat") { return ["com.openai.chat"] }
      return ["com.openai.codex", "com.openai.chat"]
    }
    return bundleIds
  }

  static func activate(bundleIds: [String]) {
    let bundleIds = preferredBundles(bundleIds)
    for _ in 0..<4 {
      if let app = runningApp(bundleIds) {
        app.unhide()
        app.activate()
        waitUntilFrontmost(bundleIds)
        if destinationIsFrontmost(bundleIds) { return }
      }
      if let bundleId = bundleIds.first,
         let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleId)
      {
        NSWorkspace.shared.open(url)
      } else if bundleIds.contains("com.openai.codex") {
        NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/ChatGPT.app"))
      } else if bundleIds.contains("com.openai.chat") {
        NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/ChatGPT (Classic).app"))
      } else if bundleIds.contains("com.todesktop.230313mzl4w4u92") {
        NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/Cursor.app"))
      }
      waitUntilFrontmost(bundleIds)
      if destinationIsFrontmost(bundleIds) { return }
    }
  }

  static func cursorPromptURL(for text: String) -> URL? {
    var components = URLComponents()
    components.scheme = "cursor"
    components.host = "anysphere.cursor-deeplink"
    components.path = "/prompt"
    components.queryItems = [URLQueryItem(name: "text", value: text)]
    guard let url = components.url, url.absoluteString.count <= cursorDeeplinkLimit else { return nil }
    return url
  }

  static func open(_ url: URL) {
    NSWorkspace.shared.open(url)
  }

  static func insert(
    into bundleIds: [String],
    text: String,
    conversationId: String? = nil,
    requireConversation: Bool = false
  ) -> InsertResult {
    let destination: ComposerDestination = bundleIds.contains(where: cursorBundles.contains) ? .cursor : .chatgpt
    switch ComposerInsertion.insert(
      destination: destination,
      text: text,
      conversationId: conversationId,
      requireConversation: requireConversation
    ) {
    case .inserted:
      return .inserted
    case .refused(let reason):
      return .refused(reason)
    }
  }

  static func composerContains(bundleIds: [String], text: String) -> Bool {
    let destination: ComposerDestination = bundleIds.contains(where: cursorBundles.contains) ? .cursor : .chatgpt
    guard let value = ComposerInsertion.readComposer(destination: destination) else { return false }
    return value.contains(text) || ComposerDraft.matchesReadback(expected: text, observed: value)
  }

  static func latestCompletedResponse(from bundleIds: [String]) -> String? {
    let destination: ComposerDestination = bundleIds.contains(where: cursorBundles.contains) ? .cursor : .chatgpt
    return LatestResponse.capture(from: destination)
  }

  static func conversationContains(_ text: String, destination: ComposerDestination) -> Bool {
    LatestResponse.conversationContains(text, destination: destination)
  }

  /// Cursor's documented prompt deeplink opens a confirmation dialog.
  /// Seeing the prompt there is not composer insertion, and Create Chat is never pressed.
  static func cursorPromptDialogContains(_ text: String) -> Bool {
    guard AXIsProcessTrusted(), let app = runningApp(cursorBundles) else { return false }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return false }
    for window in windows {
      if dialogContains(window, text: text, sawPromptTitle: false, depth: 0) { return true }
    }
    return false
  }

  /// ChatGPT's response Copy control yields the exact completed assistant text.
  /// Reconstructing the same reply from static texts dropped characters.
  /// Send is never pressed.
  private static func copyLatestChatGPTResponse(_ axApp: AXUIElement) -> String? {
    guard let button = lastCopyButton(axApp) else { return nil }
    let pasteboard = NSPasteboard.general
    let previous = pasteboard.string(forType: .string)
    let before = pasteboard.changeCount
    let pressed = AXUIElementPerformAction(button, kAXPressAction as CFString)
    guard pressed == .success else { return nil }
    var copied: String?
    for _ in 0..<12 {
      Thread.sleep(forTimeInterval: 0.1)
      if pasteboard.changeCount != before {
        copied = pasteboard.string(forType: .string)?
          .trimmingCharacters(in: .whitespacesAndNewlines)
        break
      }
    }
    pasteboard.clearContents()
    if let previous { pasteboard.setString(previous, forType: .string) }
    guard let copied, !copied.isEmpty else { return nil }
    return copied
  }

  private static func lastCopyButton(_ axApp: AXUIElement) -> AXUIElement? {
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return nil }
    var found: AXUIElement?
    var sawAssistant = false
    for window in windows {
      collectCopyButton(window, sawAssistant: &sawAssistant, found: &found, depth: 0)
    }
    return found
  }

  private static func collectCopyButton(
    _ element: AXUIElement,
    sawAssistant: inout Bool,
    found: inout AXUIElement?,
    depth: Int
  ) {
    if depth > 28 { return }
    let title = copyString(element, kAXTitleAttribute as String) ?? ""
    let value = copyString(element, kAXValueAttribute as String) ?? ""
    if title == "ChatGPT said:" || value == "ChatGPT said:" { sawAssistant = true }
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    if sawAssistant && role == (kAXButtonRole as String) && title == "Copy" {
      found = element
    }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return }
    for child in children {
      collectCopyButton(child, sawAssistant: &sawAssistant, found: &found, depth: depth + 1)
    }
  }

  private static func composerValue(bundleIds: [String]) -> String? {
    guard AXIsProcessTrusted(), let app = runningApp(bundleIds) else { return nil }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    guard let composer = findComposer(axApp, bundleIds: bundleIds) else { return nil }
    return copyString(composer, kAXValueAttribute as String)
  }

  private static func waitUntilFrontmost(_ bundleIds: [String]) {
    for _ in 0..<16 {
      if destinationIsFrontmost(bundleIds) { return }
      runningApp(bundleIds)?.activate()
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
  }

  private static func waitUntilComposer(_ axApp: AXUIElement, bundleIds: [String]) {
    for _ in 0..<16 {
      if findComposer(axApp, bundleIds: bundleIds) != nil { return }
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
  }

  private static func destinationIsFrontmost(_ bundleIds: [String]) -> Bool {
    if let front = frontmostBundleId(), bundleIds.contains(front) { return true }
    return false
  }

  private static func runningApp(_ bundleIds: [String]) -> NSRunningApplication? {
    for bundleId in bundleIds {
      if let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundleId }) {
        return app
      }
    }
    return nil
  }

  private static func dialogContains(
    _ element: AXUIElement,
    text: String,
    sawPromptTitle: Bool,
    depth: Int
  ) -> Bool {
    if depth > 20 { return false }
    let value = copyString(element, kAXValueAttribute as String) ?? ""
    let title = copyString(element, kAXTitleAttribute as String) ?? ""
    let description = copyString(element, kAXDescriptionAttribute as String) ?? ""
    let sawTitle = sawPromptTitle
      || value.contains("Create chat with prompt")
      || title.contains("Create chat with prompt")
      || description.contains("Create chat with prompt")
    if sawTitle && (value.contains(text) || title.contains(text) || description.contains(text)) {
      return true
    }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return false }
    for child in children {
      if dialogContains(child, text: text, sawPromptTitle: sawTitle, depth: depth + 1) { return true }
    }
    return false
  }

  private static func findComposer(_ axApp: AXUIElement, bundleIds: [String]) -> AXUIElement? {
    var focused: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
       let focused {
      let element = focused as! AXUIElement
      if isComposer(element, bundleIds: bundleIds) { return element }
    }
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return nil }
    for window in windows {
      if let found = searchComposer(window, bundleIds: bundleIds, depth: 0) { return found }
    }
    return nil
  }

  private static func searchComposer(_ element: AXUIElement, bundleIds: [String], depth: Int) -> AXUIElement? {
    if depth > 20 { return nil }
    if isComposer(element, bundleIds: bundleIds) { return element }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return nil }
    for child in children {
      if let found = searchComposer(child, bundleIds: bundleIds, depth: depth + 1) { return found }
    }
    return nil
  }

  private static func isComposer(_ element: AXUIElement, bundleIds: [String]) -> Bool {
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    guard role == (kAXTextAreaRole as String) || role == (kAXTextFieldRole as String) else { return false }
    var settable = DarwinBoolean(false)
    AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
    guard settable.boolValue else { return false }
    let name = copyString(element, kAXTitleAttribute as String) ?? ""
    let placeholder = copyString(element, "AXPlaceholderValue") ?? ""
    let value = copyString(element, kAXValueAttribute as String) ?? ""
    if bundleIds.contains(where: chatgptBundles.contains) {
      return chatgptComposerNames.contains(name)
        || chatgptComposerNames.contains(placeholder)
        || chatgptComposerNames.contains(value.trimmingCharacters(in: .whitespacesAndNewlines))
        || name == "Ask ChatGPT"
    }
    if bundleIds.contains(where: cursorBundles.contains) {
      return cursorComposerHints.contains(where: { placeholder.contains($0) || name.contains($0) })
        || placeholder == "Send follow-up"
    }
    return true
  }

  private static func merged(current: String, incoming: String) -> String {
    if isPlaceholder(current) { return incoming }
    if current.contains(incoming) { return current }
    return current.hasSuffix("\n") ? current + incoming : current + "\n" + incoming
  }

  private static func isPlaceholder(_ current: String) -> Bool {
    let trimmed = current.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty
      || chatgptComposerNames.contains(trimmed)
      || cursorComposerHints.contains(trimmed)
  }

  private static func focus(_ element: AXUIElement) {
    AXUIElementSetAttributeValue(element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
  }

  private static func treeContains(_ axApp: AXUIElement, _ needle: String) -> Bool {
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return false }
    for window in windows {
      if elementContains(window, needle, depth: 0) { return true }
    }
    return false
  }

  private static func elementContains(_ element: AXUIElement, _ needle: String, depth: Int) -> Bool {
    if depth > 22 { return false }
    for attribute in [kAXValueAttribute as String, kAXTitleAttribute as String, kAXDescriptionAttribute as String, "AXURL", "AXDocument", "AXIdentifier"] {
      if let value = copyString(element, attribute), value.contains(needle) { return true }
    }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return false }
    for child in children {
      if elementContains(child, needle, depth: depth + 1) { return true }
    }
    return false
  }

  private static func isStreaming(_ axApp: AXUIElement) -> Bool {
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return false }
    for window in windows {
      if elementHasStreamingHint(window, depth: 0) { return true }
    }
    return false
  }

  private static func elementHasStreamingHint(_ element: AXUIElement, depth: Int) -> Bool {
    if depth > 18 { return false }
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    if role == (kAXButtonRole as String) {
      let label = ((copyString(element, kAXTitleAttribute as String) ?? "") + " " + (copyString(element, kAXDescriptionAttribute as String) ?? "")).lowercased()
      if label == "stop" || label.contains("stop generating") || label.contains("stop streaming") { return true }
    }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return false }
    for child in children {
      if elementHasStreamingHint(child, depth: depth + 1) { return true }
    }
    return false
  }

  private static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    if let text = value as? String { return text }
    if let url = value as? URL { return url.absoluteString }
    return nil
  }
}
