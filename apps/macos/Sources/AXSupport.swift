import ApplicationServices
import Foundation

/// Shared Accessibility limits. Walks stop at the deadline, node cap, or depth cap.
enum AXSupport {
  static let messagingTimeout: Float = 0.35
  static let defaultBudget: TimeInterval = 6
  static let maxNodes = 4000
  static let maxDepth = 40

  static func deadline(after seconds: TimeInterval = defaultBudget) -> Date {
    Date().addingTimeInterval(seconds)
  }

  static func expired(_ deadline: Date) -> Bool {
    Date() > deadline || Task.isCancelled
  }

  static func prepare(_ element: AXUIElement) {
    AXUIElementSetMessagingTimeout(element, messagingTimeout)
  }

  static func children(_ element: AXUIElement) -> [AXUIElement] {
    prepare(element)
    var uniqueChildren: [AXUIElement] = []
    for attribute in [kAXChildrenAttribute as String, "AXChildrenInNavigationOrder"] {
      var value: AnyObject?
      guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success,
            let children = value as? [AXUIElement]
      else { continue }
      for child in children where !uniqueChildren.contains(where: { CFEqual($0, child) }) {
        prepare(child)
        uniqueChildren.append(child)
      }
    }
    return uniqueChildren
  }

  /// Document order. Navigation order can list a Copy control before the
  /// assistant heading that identifies the latest completed response.
  static func documentChildren(_ element: AXUIElement) -> [AXUIElement] {
    prepare(element)
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &value) == .success,
          let children = value as? [AXUIElement],
          !children.isEmpty
    else { return childrenFallback(element) }
    for child in children { prepare(child) }
    return children
  }

  private static func childrenFallback(_ element: AXUIElement) -> [AXUIElement] {
    children(element)
  }

  static func windows(_ axApp: AXUIElement) -> [AXUIElement] {
    prepare(axApp)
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
    var unique: [AXUIElement] = []
    for window in found where !unique.contains(where: { CFEqual($0, window) }) {
      prepare(window)
      unique.append(window)
    }
    return unique
  }

  static func copyString(_ element: AXUIElement, _ attribute: String) -> String? {
    prepare(element)
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    if let text = value as? String { return text }
    if let url = value as? URL { return url.absoluteString }
    return nil
  }
}
