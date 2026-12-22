import AppKit
import ApplicationServices
import Foundation

enum NativeBridge {
  static let chatgptBundles = ["com.openai.codex", "com.openai.chat"]
  static let cursorBundles = ["com.todesktop.230313mzl4w4u92"]
  static let cursorDeeplinkLimit = 10_000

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

  static func insert(into bundleIds: [String], text: String) -> Bool {
    activate(bundleIds: bundleIds)
    Thread.sleep(forTimeInterval: 0.35)
    guard AXIsProcessTrusted() else { return false }
    guard let app = runningApp(bundleIds) else { return false }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    guard let composer = findComposer(axApp) else { return false }
    let current = copyString(composer, kAXValueAttribute as String) ?? ""
    let next = merged(current: current, incoming: text)
    let set = AXUIElementSetAttributeValue(composer, kAXValueAttribute as CFString, next as CFTypeRef)
    guard set == .success else { return false }
    Thread.sleep(forTimeInterval: 0.15)
    return composerContains(bundleIds: bundleIds, text: text)
  }

  static func composerContains(bundleIds: [String], text: String) -> Bool {
    guard AXIsProcessTrusted(), let app = runningApp(bundleIds) else { return false }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    guard let composer = findComposer(axApp) else { return false }
    let value = copyString(composer, kAXValueAttribute as String) ?? ""
    return value.contains(text)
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

  private static func findComposer(_ axApp: AXUIElement) -> AXUIElement? {
    var focused: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
       let focused {
      let element = focused as! AXUIElement
      if isComposer(element) { return element }
    }
    var windowsValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
          let windows = windowsValue as? [AXUIElement]
    else { return nil }
    for window in windows {
      if let found = searchComposer(window, depth: 0) { return found }
    }
    return nil
  }

  private static func searchComposer(_ element: AXUIElement, depth: Int) -> AXUIElement? {
    if depth > 18 { return nil }
    if isComposer(element) { return element }
    var childrenValue: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &childrenValue) == .success,
          let children = childrenValue as? [AXUIElement]
    else { return nil }
    for child in children {
      if let found = searchComposer(child, depth: depth + 1) { return found }
    }
    return nil
  }

  private static func isComposer(_ element: AXUIElement) -> Bool {
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    guard role == (kAXTextAreaRole as String) || role == (kAXTextFieldRole as String) else { return false }
    var settable = DarwinBoolean(false)
    AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
    return settable.boolValue
  }

  private static func merged(current: String, incoming: String) -> String {
    let trimmed = current.trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty || trimmed == "Ask ChatGPT" || trimmed == "Ask anything" || trimmed == "Ask anything…" {
      return incoming
    }
    if current.contains(incoming) { return current }
    return current.hasSuffix("\n") ? current + incoming : current + "\n" + incoming
  }

  private static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    return value as? String
  }
}
