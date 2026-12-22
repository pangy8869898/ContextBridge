import AppKit
import ApplicationServices
import Foundation

enum ComposerInsertResult {
  case inserted
  case refused(String)
}

/// Accessibility insertion into the native ChatGPT or Cursor composer.
/// Success is reported only after an independent composer readback.
/// Send, Submit, and Create Chat are never pressed. No submit key is sent.
enum ComposerInsertion {
  static let chatgptBundles = ["com.openai.codex", "com.openai.chat"]
  static let cursorBundles = ["com.todesktop.230313mzl4w4u92"]
  static let identityAttributes = ["AXURL", "AXDocument", "AXIdentifier", "AXDOMIdentifier"]
  static let maxDepth = 40
  static let maxNodes = 8000

  static func insert(
    destination: ComposerDestination,
    text: String,
    conversationId: String? = nil,
    requireConversation: Bool = false
  ) -> ComposerInsertResult {
    if text.isEmpty {
      return .refused("The transferred text is empty.")
    }
    let bundleIds = destination == .chatgpt ? preferredChatGPTBundles() : cursorBundles
    activate(bundleIds: bundleIds)
    waitUntilFrontmost(bundleIds)
    guard AXIsProcessTrusted() else {
      return .refused("Accessibility is not trusted for ContextBridge. After an ad-hoc rebuild, remove the old ContextBridge entry in System Settings and add this copy.")
    }
    guard destinationIsFrontmost(bundleIds) else {
      return .refused("The destination application is not frontmost.")
    }
    guard let app = destinationApp(bundleIds) else {
      return .refused("The destination application is not running.")
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    prepareAccessibility(axApp, destination: destination)
    wakeIfNeeded(axApp, destination: destination)
    waitUntilComposer(axApp, destination: destination)

    if requireConversation {
      guard destination == .chatgpt else {
        return .refused("Cursor does not expose a conversation id, so the intended conversation cannot be verified.")
      }
      guard let conversationId, !conversationId.isEmpty else {
        return .refused("The original conversation is not bound.")
      }
      if !conversationVerified(axApp, conversationId: conversationId) {
        return .refused("The intended ChatGPT conversation could not be verified.")
      }
    } else if destination == .chatgpt, !conversationSurfaceReadable(axApp) {
      return .refused("The intended ChatGPT conversation could not be verified.")
    }

    let composers = findComposers(axApp, destination: destination)
    if composers.isEmpty {
      return .refused("The intended composer could not be identified.")
    }
    if composers.count > 1 {
      return .refused("More than one composer was visible, so insertion was refused.")
    }
    let composer = composers[0]
    focus(composer)
    let originalRaw = copyString(composer, kAXValueAttribute as String) ?? ""
    let draftBefore = ComposerDraft.draft(from: originalRaw, destination: destination)
    let expected = ComposerDraft.merged(draft: draftBefore, incoming: text)
    if ComposerDraft.verify(draftBefore: draftBefore, incoming: text, observed: originalRaw) {
      return .inserted
    }

    let set = AXUIElementSetAttributeValue(composer, kAXValueAttribute as CFString, expected as CFTypeRef)
    guard set == .success else {
      restore(axApp, destination: destination, originalRaw: originalRaw)
      return .refused("The composer rejected the inserted text.")
    }

    var observed: String?
    for _ in 0..<8 {
      pause(0.15)
      guard destinationIsFrontmost(bundleIds) else { break }
      observed = independentReadback(bundleIds: bundleIds, destination: destination)
      if let observed, ComposerDraft.verify(draftBefore: draftBefore, incoming: text, observed: observed) {
        return .inserted
      }
    }
    restore(axApp, destination: destination, originalRaw: originalRaw)
    if let observed, !ComposerDraft.draftPreserved(draftBefore: draftBefore, observed: observed) {
      return .refused("The existing draft was not preserved.")
    }
    return .refused("Insertion could not be verified.")
  }

  static func readComposer(destination: ComposerDestination) -> String? {
    let bundleIds = destination == .chatgpt ? preferredChatGPTBundles() : cursorBundles
    for _ in 0..<3 {
      activate(bundleIds: bundleIds)
      waitUntilFrontmost(bundleIds)
      guard destinationIsFrontmost(bundleIds), let app = destinationApp(bundleIds) else { continue }
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      prepareAccessibility(axApp, destination: destination)
      wakeIfNeeded(axApp, destination: destination)
      waitUntilComposer(axApp, destination: destination)
      if let value = independentReadback(bundleIds: bundleIds, destination: destination) {
        return value
      }
    }
    return nil
  }

  static func conversationVerified(_ axApp: AXUIElement, conversationId: String) -> Bool {
    var values: [String] = []
    let roots = windows(axApp)
    if roots.isEmpty {
      collectIdentityAttributes(axApp, into: &values, depth: 0, seen: 0)
    } else {
      for window in roots {
        collectIdentityAttributes(window, into: &values, depth: 0, seen: 0)
      }
    }
    return ComposerDraft.conversationIdVisible(in: values, conversationId: conversationId)
  }

  private static func preferredChatGPTBundles() -> [String] {
    let running = Set(NSWorkspace.shared.runningApplications.compactMap(\.bundleIdentifier))
    if running.contains("com.openai.codex") { return ["com.openai.codex"] }
    if running.contains("com.openai.chat") { return ["com.openai.chat"] }
    return chatgptBundles
  }

  private static func activate(bundleIds: [String]) {
    for _ in 0..<4 {
      if let app = runningDestination(bundleIds) {
        app.unhide()
        _ = app.activate()
        waitUntilFrontmost(bundleIds, attempts: 8)
        if destinationIsFrontmost(bundleIds) { return }
      }
      // NSRunningApplication.activate() can return true without bringing a
      // background app forward. Opening the application bundle does activate it.
      if let url = applicationURL(bundleIds) {
        NSWorkspace.shared.open(url)
      }
      waitUntilFrontmost(bundleIds, attempts: 10)
      if destinationIsFrontmost(bundleIds) { return }
    }
  }

  private static func applicationURL(_ bundleIds: [String]) -> URL? {
    for bundleId in bundleIds {
      if let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: bundleId) {
        return url
      }
    }
    if bundleIds.contains("com.openai.codex") {
      return URL(fileURLWithPath: "/Applications/ChatGPT.app")
    }
    if bundleIds.contains("com.openai.chat") {
      return URL(fileURLWithPath: "/Applications/ChatGPT (Classic).app")
    }
    if bundleIds.contains("com.todesktop.230313mzl4w4u92") {
      return URL(fileURLWithPath: "/Applications/Cursor.app")
    }
    return nil
  }

  private static func prepareAccessibility(_ axApp: AXUIElement, destination: ComposerDestination) {
    if destination == .cursor {
      _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }
    if let window = windows(axApp).first(where: { windowHasContent($0) }) ?? windows(axApp).first {
      _ = AXUIElementPerformAction(window, kAXRaiseAction as CFString)
      _ = AXUIElementSetAttributeValue(window, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    }
  }

  private static func wakeIfNeeded(_ axApp: AXUIElement, destination: ComposerDestination) {
    if destination != .chatgpt { return }
    if conversationSurfaceReadable(axApp) { return }
    for window in windows(axApp) {
      _ = AXUIElementPerformAction(window, kAXRaiseAction as CFString)
      _ = AXUIElementSetAttributeValue(window, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    }
    pause(0.35)
  }

  private static func conversationSurfaceReadable(_ axApp: AXUIElement) -> Bool {
    if !findComposers(axApp, destination: .chatgpt).isEmpty { return true }
    for window in windows(axApp) {
      if nodeCount(window) >= 40 { return true }
    }
    return false
  }

  private static func waitUntilFrontmost(_ bundleIds: [String], attempts: Int = 20) {
    for _ in 0..<attempts {
      if destinationIsFrontmost(bundleIds) { return }
      if let app = runningDestination(bundleIds) {
        app.unhide()
        _ = app.activate()
      }
      pause(0.15)
    }
  }

  private static func waitUntilComposer(_ axApp: AXUIElement, destination: ComposerDestination) {
    for _ in 0..<20 {
      if !findComposers(axApp, destination: destination).isEmpty { return }
      prepareAccessibility(axApp, destination: destination)
      pause(0.15)
    }
  }

  /// Command-line tools do not always refresh NSWorkspace.frontmostApplication
  /// until the run loop is pumped. The menu bar owner and the Accessibility
  /// focused application are independent checks that the destination is in front.
  /// NSRunningApplication.isActive is not used alone, because it can stay true
  /// after another app has already come forward.
  private static func destinationIsFrontmost(_ bundleIds: [String]) -> Bool {
    pumpRunLoop()
    if axFocusedApplicationMatches(bundleIds) { return true }
    if let menu = NSWorkspace.shared.menuBarOwningApplication?.bundleIdentifier, bundleIds.contains(menu) {
      return axFocusedBundleId() == nil
    }
    if let front = NSWorkspace.shared.frontmostApplication?.bundleIdentifier, bundleIds.contains(front) {
      return axFocusedBundleId() == nil
    }
    return false
  }

  private static func destinationApp(_ bundleIds: [String]) -> NSRunningApplication? {
    if destinationIsFrontmost(bundleIds), let app = runningDestination(bundleIds) {
      return app
    }
    return runningDestination(bundleIds)
  }

  private static func runningDestination(_ bundleIds: [String]) -> NSRunningApplication? {
    for bundleId in bundleIds {
      if let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundleId }) {
        return app
      }
    }
    return nil
  }

  private static func axFocusedApplicationMatches(_ bundleIds: [String]) -> Bool {
    guard let id = axFocusedBundleId() else { return false }
    return bundleIds.contains(id)
  }

  private static func axFocusedBundleId() -> String? {
    let system = AXUIElementCreateSystemWide()
    var focused: AnyObject?
    guard AXUIElementCopyAttributeValue(system, kAXFocusedApplicationAttribute as CFString, &focused) == .success,
          let focused
    else { return nil }
    var pid: pid_t = 0
    guard AXUIElementGetPid(focused as! AXUIElement, &pid) == .success else { return nil }
    return NSRunningApplication(processIdentifier: pid)?.bundleIdentifier
  }

  private static func pause(_ seconds: TimeInterval) {
    RunLoop.current.run(until: Date().addingTimeInterval(seconds))
  }

  private static func pumpRunLoop() {
    RunLoop.current.run(until: Date().addingTimeInterval(0.01))
  }

  private static func independentReadback(bundleIds: [String], destination: ComposerDestination) -> String? {
    guard AXIsProcessTrusted(), destinationIsFrontmost(bundleIds), let app = destinationApp(bundleIds) else {
      return nil
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    for _ in 0..<8 {
      prepareAccessibility(axApp, destination: destination)
      wakeIfNeeded(axApp, destination: destination)
      let composers = findComposers(axApp, destination: destination)
      if composers.count == 1 {
        return copyString(composers[0], kAXValueAttribute as String)
      }
      pause(0.12)
    }
    return nil
  }

  private static func restore(_ axApp: AXUIElement, destination: ComposerDestination, originalRaw: String) {
    let composers = findComposers(axApp, destination: destination)
    guard composers.count == 1 else { return }
    _ = AXUIElementSetAttributeValue(composers[0], kAXValueAttribute as CFString, originalRaw as CFTypeRef)
  }

  private static func findComposers(_ axApp: AXUIElement, destination: ComposerDestination) -> [AXUIElement] {
    var found: [AXUIElement] = []
    var focused: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
       let focused
    {
      let element = focused as! AXUIElement
      if isComposer(element, destination: destination) {
        found.append(element)
      }
    }
    for window in windows(axApp) {
      var seen = 0
      collectComposers(window, destination: destination, into: &found, depth: 0, seen: &seen)
    }
    if found.isEmpty {
      var seen = 0
      collectComposers(axApp, destination: destination, into: &found, depth: 0, seen: &seen)
    }
    return unique(found)
  }

  private static func collectComposers(
    _ element: AXUIElement,
    destination: ComposerDestination,
    into found: inout [AXUIElement],
    depth: Int,
    seen: inout Int
  ) {
    if depth > maxDepth || seen > maxNodes { return }
    seen += 1
    if isComposer(element, destination: destination) {
      found.append(element)
    }
    for child in children(element) {
      collectComposers(child, destination: destination, into: &found, depth: depth + 1, seen: &seen)
    }
  }

  static func isComposer(_ element: AXUIElement, destination: ComposerDestination) -> Bool {
    let role = copyString(element, kAXRoleAttribute as String) ?? ""
    guard role == (kAXTextAreaRole as String) else { return false }
    var settable = DarwinBoolean(false)
    AXUIElementIsAttributeSettable(element, kAXValueAttribute as CFString, &settable)
    guard settable.boolValue else { return false }
    let name = copyString(element, kAXTitleAttribute as String) ?? ""
    let placeholder = copyString(element, "AXPlaceholderValue") ?? ""
    let description = copyString(element, kAXDescriptionAttribute as String) ?? ""
    let value = copyString(element, kAXValueAttribute as String) ?? ""
    switch destination {
    case .chatgpt:
      if ComposerDraft.chatgptPlaceholders.contains(name) { return true }
      if ComposerDraft.chatgptPlaceholders.contains(description) { return true }
      if ComposerDraft.chatgptPlaceholders.contains(placeholder) { return true }
      if ComposerDraft.chatgptPlaceholders.contains(value.trimmingCharacters(in: .whitespacesAndNewlines)) {
        return true
      }
      // ChatGPT Classic exposes a nameless settable text area as the composer.
      // The newer ChatGPT app names the composer, so a nameless text area is not used there.
      if NSWorkspace.shared.runningApplications.contains(where: { $0.bundleIdentifier == "com.openai.codex" }) {
        return false
      }
      return name.isEmpty && placeholder.isEmpty && description.isEmpty
    case .cursor:
      return placeholder.contains("Send follow-up")
        || description == "Prompt"
        || ComposerDraft.cursorPlaceholders.contains(where: { placeholder.contains($0) || name.contains($0) })
    }
  }

  private static func windows(_ axApp: AXUIElement) -> [AXUIElement] {
    var found: [AXUIElement] = []
    var windowsValue: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue) == .success,
       let windows = windowsValue as? [AXUIElement]
    {
      found.append(contentsOf: windows)
    }
    for attribute in [kAXMainWindowAttribute as String, kAXFocusedWindowAttribute as String] {
      var value: AnyObject?
      guard AXUIElementCopyAttributeValue(axApp, attribute as CFString, &value) == .success, let value else { continue }
      found.append(value as! AXUIElement)
    }
    return unique(found)
  }

  private static func windowHasContent(_ window: AXUIElement) -> Bool {
    !children(window).isEmpty
  }

  private static func children(_ element: AXUIElement) -> [AXUIElement] {
    var uniqueChildren: [AXUIElement] = []
    for attribute in [kAXChildrenAttribute as String, "AXChildrenInNavigationOrder"] {
      var value: AnyObject?
      guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success,
            let children = value as? [AXUIElement]
      else { continue }
      for child in children where !uniqueChildren.contains(where: { CFEqual($0, child) }) {
        uniqueChildren.append(child)
      }
    }
    return uniqueChildren
  }

  private static func unique(_ elements: [AXUIElement]) -> [AXUIElement] {
    var result: [AXUIElement] = []
    for element in elements where !result.contains(where: { CFEqual($0, element) }) {
      result.append(element)
    }
    return result
  }

  private static func collectIdentityAttributes(
    _ element: AXUIElement,
    into values: inout [String],
    depth: Int,
    seen: Int
  ) {
    if depth > maxDepth || seen > maxNodes { return }
    for attribute in identityAttributes {
      if let value = copyString(element, attribute), !value.isEmpty {
        values.append(value)
      }
    }
    var next = seen + 1
    for child in children(element) {
      collectIdentityAttributes(child, into: &values, depth: depth + 1, seen: next)
      next += 1
    }
  }

  private static func nodeCount(_ element: AXUIElement) -> Int {
    var seen = 0
    countNodes(element, depth: 0, seen: &seen)
    return seen
  }

  private static func countNodes(_ element: AXUIElement, depth: Int, seen: inout Int) {
    if depth > maxDepth || seen > maxNodes { return }
    seen += 1
    for child in children(element) {
      countNodes(child, depth: depth + 1, seen: &seen)
    }
  }

  private static func focus(_ element: AXUIElement) {
    _ = AXUIElementSetAttributeValue(element, kAXFocusedAttribute as CFString, kCFBooleanTrue)
  }

  private static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    if let text = value as? String { return text }
    if let url = value as? URL { return url.absoluteString }
    return nil
  }
}
