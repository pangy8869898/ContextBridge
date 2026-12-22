import AppKit
import ApplicationServices
import Foundation

/// Captures the latest completed assistant response through the application's
/// Copy control. Reconstructing the same reply from static texts is not used.
/// Send is never pressed. The previous clipboard is restored.
enum LatestResponse {
  static var lastFailure = ""

  static func capture(from destination: ComposerDestination) -> String? {
    lastFailure = ""
    let bundleIds = ComposerInsertion.bundles(for: destination)
    ComposerInsertion.activateForCapture(bundleIds: bundleIds)
    guard AXIsProcessTrusted() else {
      lastFailure = "Accessibility is not trusted."
      return nil
    }
    guard ComposerInsertion.isFrontmost(bundleIds) else {
      lastFailure = "The source application is not frontmost."
      return nil
    }
    guard let app = NSWorkspace.shared.runningApplications.first(where: { bundleIds.contains($0.bundleIdentifier ?? "") })
    else {
      lastFailure = "The source application is not running."
      return nil
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    AXSupport.prepare(axApp)
    if destination == .cursor {
      _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }
    let deadline = AXSupport.deadline()
    if isStreaming(axApp, deadline: deadline) {
      lastFailure = "The latest response is still streaming."
      return nil
    }
    guard let button = lastCopyButton(axApp, destination: destination, deadline: deadline) else {
      lastFailure = "The latest completed response Copy control was not found."
      return nil
    }
    guard let copied = copyFrom(button) else {
      lastFailure = "The Copy control did not yield the completed response."
      return nil
    }
    return copied
  }

  static func conversationContains(_ text: String, destination: ComposerDestination) -> Bool {
    let needle = excerpt(text)
    guard !needle.isEmpty else { return false }
    let bundleIds = ComposerInsertion.bundles(for: destination)
    ComposerInsertion.activateForCapture(bundleIds: bundleIds)
    guard AXIsProcessTrusted() else {
      lastFailure = "Accessibility is not trusted."
      return false
    }
    guard ComposerInsertion.isFrontmost(bundleIds) else {
      lastFailure = "The source application is not frontmost."
      return false
    }
    guard let app = NSWorkspace.shared.runningApplications.first(where: { bundleIds.contains($0.bundleIdentifier ?? "") })
    else {
      lastFailure = "The source application is not running."
      return false
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    AXSupport.prepare(axApp)
    if destination == .cursor {
      _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }
    let deadline = AXSupport.deadline(after: 4)
    while !AXSupport.expired(deadline) {
      ComposerInsertion.wakeConversation(destination: destination)
      if search(axApp, needle: needle) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.25))
    }
    lastFailure = "The originating text was not visible in the open conversation."
    return false
  }

  private static func search(_ axApp: AXUIElement, needle: String) -> Bool {
    let deadline = AXSupport.deadline()
    var seen = 0
    var joined = ""
    let roots = AXSupport.windows(axApp)
    if roots.isEmpty {
      if contains(axApp, needle: needle, deadline: deadline, depth: 0, seen: &seen, joined: &joined) {
        return true
      }
    } else {
      for window in roots {
        if contains(window, needle: needle, deadline: deadline, depth: 0, seen: &seen, joined: &joined) {
          return true
        }
      }
    }
    return matchesExcerpt(joined, excerpt: needle)
  }

  static func excerpt(_ text: String) -> String {
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    let line = trimmed.split(whereSeparator: \.isNewline).map(String.init).first { !$0.trimmingCharacters(in: .whitespaces).isEmpty } ?? trimmed
    let compact = line.trimmingCharacters(in: .whitespacesAndNewlines)
    if compact.count <= 80 { return compact }
    return String(compact.prefix(80))
  }

  static func matchesExcerpt(_ haystack: String, excerpt: String) -> Bool {
    !excerpt.isEmpty && haystack.contains(excerpt)
  }

  private static func lastCopyButton(
    _ axApp: AXUIElement,
    destination: ComposerDestination,
    deadline: Date
  ) -> AXUIElement? {
    var nodes = flatten(axApp, deadline: deadline, documentOrder: true)
    if destination == .chatgpt, !nodes.contains(where: isAssistantMarker) {
      nodes = flatten(axApp, deadline: deadline, documentOrder: false)
    }
    if destination == .cursor, !nodes.contains(where: isTranscript) {
      nodes = flatten(axApp, deadline: deadline, documentOrder: false)
    }
    var inScope = false
    var found: AXUIElement?
    for node in nodes {
      if destination == .chatgpt, isAssistantMarker(node) { inScope = true }
      if destination == .chatgpt, isUserMarker(node) { inScope = false }
      if destination == .cursor, isTranscript(node) { inScope = true }
      let role = AXSupport.copyString(node, kAXRoleAttribute as String) ?? ""
      let title = AXSupport.copyString(node, kAXTitleAttribute as String) ?? ""
      let desc = AXSupport.copyString(node, kAXDescriptionAttribute as String) ?? ""
      if inScope && role == (kAXButtonRole as String) && isCopyControl(title: title, description: desc, destination: destination) {
        found = node
      }
    }
    return found
  }

  private static func flatten(_ axApp: AXUIElement, deadline: Date, documentOrder: Bool) -> [AXUIElement] {
    var nodes: [AXUIElement] = []
    var seen = 0
    let roots = AXSupport.windows(axApp)
    if roots.isEmpty {
      collect(axApp, into: &nodes, deadline: deadline, depth: 0, seen: &seen, documentOrder: documentOrder)
    } else {
      for window in roots {
        collect(window, into: &nodes, deadline: deadline, depth: 0, seen: &seen, documentOrder: documentOrder)
      }
    }
    return nodes
  }

  private static func collect(
    _ element: AXUIElement,
    into nodes: inout [AXUIElement],
    deadline: Date,
    depth: Int,
    seen: inout Int,
    documentOrder: Bool
  ) {
    if AXSupport.expired(deadline) || depth > AXSupport.maxDepth || seen > AXSupport.maxNodes { return }
    seen += 1
    nodes.append(element)
    let children = documentOrder ? AXSupport.documentChildren(element) : AXSupport.children(element)
    for child in children {
      collect(child, into: &nodes, deadline: deadline, depth: depth + 1, seen: &seen, documentOrder: documentOrder)
    }
  }

  private static func isAssistantMarker(_ element: AXUIElement) -> Bool {
    labeled(element, "ChatGPT said:")
  }

  private static func isUserMarker(_ element: AXUIElement) -> Bool {
    labeled(element, "You said:")
  }

  private static func isTranscript(_ element: AXUIElement) -> Bool {
    labeled(element, "Chat transcript")
  }

  private static func labeled(_ element: AXUIElement, _ text: String) -> Bool {
    let title = AXSupport.copyString(element, kAXTitleAttribute as String) ?? ""
    let value = AXSupport.copyString(element, kAXValueAttribute as String) ?? ""
    let desc = AXSupport.copyString(element, kAXDescriptionAttribute as String) ?? ""
    return title == text || value == text || desc == text
  }

  private static func isCopyControl(title: String, description: String, destination: ComposerDestination) -> Bool {
    let labels = [title, description]
    if destination == .chatgpt {
      return labels.contains("Copy") && !labels.contains("Copy message")
    }
    return labels.contains("Copy message") || labels.contains("Copy")
  }

  private static func copyFrom(_ button: AXUIElement) -> String? {
    let pasteboard = NSPasteboard.general
    let previous = pasteboard.string(forType: .string)
    let before = pasteboard.changeCount
    let pressed = AXUIElementPerformAction(button, kAXPressAction as CFString)
    guard pressed == .success else { return nil }
    var copied: String?
    for _ in 0..<12 {
      RunLoop.current.run(until: Date().addingTimeInterval(0.1))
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

  private static func isStreaming(_ axApp: AXUIElement, deadline: Date) -> Bool {
    var seen = 0
    for window in AXSupport.windows(axApp) {
      if streaming(window, deadline: deadline, depth: 0, seen: &seen) { return true }
    }
    return false
  }

  private static func streaming(_ element: AXUIElement, deadline: Date, depth: Int, seen: inout Int) -> Bool {
    if AXSupport.expired(deadline) || depth > 24 || seen > AXSupport.maxNodes { return false }
    seen += 1
    let role = AXSupport.copyString(element, kAXRoleAttribute as String) ?? ""
    if role == (kAXButtonRole as String) {
      let label = ((AXSupport.copyString(element, kAXTitleAttribute as String) ?? "") + " " + (AXSupport.copyString(element, kAXDescriptionAttribute as String) ?? "")).lowercased()
      if label.contains("stop generating") || label.contains("stop streaming") || label.trimmingCharacters(in: .whitespaces) == "stop" {
        return true
      }
    }
    for child in AXSupport.documentChildren(element) {
      if streaming(child, deadline: deadline, depth: depth + 1, seen: &seen) { return true }
    }
    return false
  }

  private static func contains(
    _ element: AXUIElement,
    needle: String,
    deadline: Date,
    depth: Int,
    seen: inout Int,
    joined: inout String
  ) -> Bool {
    if AXSupport.expired(deadline) || depth > AXSupport.maxDepth || seen > AXSupport.maxNodes { return false }
    seen += 1
    for attribute in [kAXValueAttribute as String, kAXTitleAttribute as String, kAXDescriptionAttribute as String] {
      if let value = AXSupport.copyString(element, attribute), !value.isEmpty {
        if matchesExcerpt(value, excerpt: needle) || value.contains(needle) { return true }
        if joined.count < 20_000 { joined += value + "\n" }
      }
    }
    for child in AXSupport.documentChildren(element) {
      if contains(child, needle: needle, deadline: deadline, depth: depth + 1, seen: &seen, joined: &joined) {
        return true
      }
    }
    return false
  }
}
