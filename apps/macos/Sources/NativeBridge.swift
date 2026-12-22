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
  }

  static func sourceClient(for bundleId: String?) -> String? {
    guard let bundleId else { return nil }
    if chatgptBundles.contains(bundleId) { return "chatgpt" }
    if cursorBundles.contains(bundleId) { return "cursor" }
    return nil
  }

  static func activate(bundleIds: [String]) {
    let running = NSWorkspace.shared.runningApplications.filter { app in
      guard let id = app.bundleIdentifier else { return false }
      return bundleIds.contains(id)
    }
    if let app = running.first {
      app.activate()
      return
    }
    if bundleIds.contains("com.openai.codex") {
      NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/ChatGPT.app"))
    } else if bundleIds.contains("com.todesktop.230313mzl4w4u92") {
      NSWorkspace.shared.open(URL(fileURLWithPath: "/Applications/Cursor.app"))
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
    activate(bundleIds: bundleIds)
    waitUntilFrontmost(bundleIds)
    guard AXIsProcessTrusted() else {
      return .refused("Accessibility is not trusted for ContextBridge.")
    }
    guard destinationIsFrontmost(bundleIds) else {
      return .refused("The destination application is not frontmost.")
    }
    guard let app = runningApp(bundleIds) else {
      return .refused("The destination application is not running.")
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    waitUntilComposer(axApp, bundleIds: bundleIds)
    if requireConversation {
      guard let conversationId, !conversationId.isEmpty else {
        return .refused("The original conversation is not bound.")
      }
      if bundleIds.contains(where: chatgptBundles.contains) {
        if treeContains(axApp, "Ready to dive in") {
          return .refused("The intended ChatGPT conversation could not be verified.")
        }
        if !treeContains(axApp, conversationId) {
          return .refused("The intended ChatGPT conversation could not be verified.")
        }
      }
    }
    guard let composer = findComposer(axApp, bundleIds: bundleIds) else {
      return .refused("The intended composer could not be identified.")
    }
    focus(composer)
    let current = copyString(composer, kAXValueAttribute as String) ?? ""
    let next = merged(current: current, incoming: text)
    let set = AXUIElementSetAttributeValue(composer, kAXValueAttribute as CFString, next as CFTypeRef)
    guard set == .success else {
      return .refused("The composer rejected the inserted text.")
    }
    Thread.sleep(forTimeInterval: 0.2)
    guard composerContains(bundleIds: bundleIds, text: text) else {
      return .refused("Insertion could not be verified.")
    }
    let after = composerValue(bundleIds: bundleIds) ?? ""
    if !isPlaceholder(current) && !current.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && !after.contains(current.trimmingCharacters(in: .whitespacesAndNewlines)) && current != after {
      return .refused("The existing draft was not preserved.")
    }
    return .inserted
  }

  static func composerContains(bundleIds: [String], text: String) -> Bool {
    guard let value = composerValue(bundleIds: bundleIds) else { return false }
    return value.contains(text)
  }

  static func latestCompletedResponse(from bundleIds: [String]) -> String? {
    activate(bundleIds: bundleIds)
    waitUntilFrontmost(bundleIds)
    guard AXIsProcessTrusted(), destinationIsFrontmost(bundleIds), let app = runningApp(bundleIds) else { return nil }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    if isStreaming(axApp) { return nil }
    let chunks = responseChunks(axApp)
    guard let last = chunks.last, last.count >= 40 else { return nil }
    // ChatGPT currently exposes almost no response text. Cursor splits a reply
    // across short static texts. A single complete last response is required.
    if bundleIds.contains(where: chatgptBundles.contains) { return nil }
    if chunks.count > 1 && last.count < 200 { return nil }
    return last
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

  private static func composerValue(bundleIds: [String]) -> String? {
    guard AXIsProcessTrusted(), let app = runningApp(bundleIds) else { return nil }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    guard let composer = findComposer(axApp, bundleIds: bundleIds) else { return nil }
    return copyString(composer, kAXValueAttribute as String)
  }

  private static func waitUntilFrontmost(_ bundleIds: [String]) {
    for _ in 0..<16 {
      if destinationIsFrontmost(bundleIds) { return }
      Thread.sleep(forTimeInterval: 0.15)
    }
  }

  private static func waitUntilComposer(_ axApp: AXUIElement, bundleIds: [String]) {
    for _ in 0..<16 {
      if findComposer(axApp, bundleIds: bundleIds) != nil { return }
      Thread.sleep(forTimeInterval: 0.15)
    }
  }

  private static func destinationIsFrontmost(_ bundleIds: [String]) -> Bool {
    guard let front = frontmostBundleId() else { return false }
    return bundleIds.contains(front)
  }

  private static func runningApp(_ bundleIds: [String]) -> NSRunningApplication? {
    NSWorkspace.shared.runningApplications.first { app in
      guard let id = app.bundleIdentifier else { return false }
      return bundleIds.contains(id)
    }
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

  private static func responseChunks(_ axApp: AXUIElement) -> [String] {
    var chunks: [String] = []
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return [] }
    for window in windows {
      collectResponseChunks(window, into: &chunks, depth: 0)
    }
    return chunks
  }

  private static func collectResponseChunks(_ element: AXUIElement, into chunks: inout [String], depth: Int) {
    if depth > 22 { return }
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    if role == (kAXStaticTextRole as String) {
      let value = (copyString(element, kAXValueAttribute as String) ?? copyString(element, kAXTitleAttribute as String) ?? "")
        .trimmingCharacters(in: .whitespacesAndNewlines)
      if value.count >= 40 && !isPlaceholder(value) { chunks.append(value) }
    }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return }
    for child in children {
      collectResponseChunks(child, into: &chunks, depth: depth + 1)
    }
  }

  private static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    if let text = value as? String { return text }
    if let url = value as? URL { return url.absoluteString }
    return nil
  }
}
