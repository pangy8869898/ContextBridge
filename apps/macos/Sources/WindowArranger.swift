import AppKit
import ApplicationServices
import Foundation

struct ArrangedApp {
  let id: String
  let bundleIds: [String]
}

enum WindowArranger {
  static func arrange(apps: [ArrangedApp], workspaceFrame: CGRect) -> String {
    guard AXIsProcessTrusted() else {
      return "Accessibility is required to arrange application windows. Opening an application still works."
    }
    let frames = tileFrames(count: apps.count, around: workspaceFrame)
    var moved = 0
    for (index, app) in apps.enumerated() {
      guard index < frames.count else { break }
      if moveFrontWindow(bundleIds: app.bundleIds, to: frames[index]) {
        moved += 1
      }
    }
    if moved == 0 {
      return "No application window was arranged. Open the applications first."
    }
    return "Arranged \(moved) application window\(moved == 1 ? "" : "s"). ContextBridge did not type or send anything."
  }

  static func tileFrames(count: Int, around workspace: CGRect) -> [CGRect] {
    let screen = NSScreen.main?.visibleFrame ?? CGRect(x: 0, y: 0, width: 1440, height: 900)
    let gap: CGFloat = 8
    if count <= 0 { return [] }
    if count == 1 {
      return [CGRect(x: screen.minX + gap, y: screen.minY + gap, width: screen.width - gap * 2, height: screen.height - gap * 2)]
    }
    let width = (screen.width - gap * CGFloat(count + 1)) / CGFloat(count)
    return (0..<count).map { index in
      CGRect(
        x: screen.minX + gap + CGFloat(index) * (width + gap),
        y: screen.minY + gap,
        width: width,
        height: screen.height - gap * 2
      )
    }
  }

  private static func moveFrontWindow(bundleIds: [String], to frame: CGRect) -> Bool {
    let running = NSWorkspace.shared.runningApplications.filter { app in
      guard let id = app.bundleIdentifier else { return false }
      return bundleIds.contains(id)
    }
    guard let process = running.first else { return false }
    let axApp = AXUIElementCreateApplication(process.processIdentifier)
    var windowsValue: CFTypeRef?
    let copy = AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &windowsValue)
    guard copy == .success, let windows = windowsValue as? [AXUIElement], let window = windows.first else {
      return false
    }
    var position = frame.origin
    var size = frame.size
    guard let positionValue = AXValueCreate(.cgPoint, &position),
          let sizeValue = AXValueCreate(.cgSize, &size) else { return false }
    let moved = AXUIElementSetAttributeValue(window, kAXPositionAttribute as CFString, positionValue)
    let resized = AXUIElementSetAttributeValue(window, kAXSizeAttribute as CFString, sizeValue)
    return moved == .success || resized == .success
  }
}
