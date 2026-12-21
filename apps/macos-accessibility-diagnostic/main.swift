import AppKit
import ApplicationServices
import Foundation

/// Read-only Accessibility probe for ChatGPT and Cursor.
/// It counts roles and attribute names. It does not print message text,
/// does not type, and does not press Send.

let prompt = CommandLine.arguments.contains("--prompt")
let trustOptions = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: prompt] as CFDictionary
let trusted = AXIsProcessTrustedWithOptions(trustOptions)

struct RoleCount {
  var count = 0
  var withValue = 0
  var valueSettable = 0
  var withSelectedText = 0
}

let maxDepth = 5
let maxNodes = 350

func stringAttr(_ element: AXUIElement, _ name: String) -> String? {
  var value: CFTypeRef?
  guard AXUIElementCopyAttributeValue(element, name as CFString, &value) == .success else {
    return nil
  }
  return value as? String
}

func boolAttr(_ element: AXUIElement, _ name: String) -> Bool {
  stringAttr(element, name) != nil
}

func isSettable(_ element: AXUIElement, _ name: String) -> Bool {
  var settable = DarwinBoolean(false)
  return AXUIElementIsAttributeSettable(element, name as CFString, &settable) == .success
    && settable.boolValue
}

func children(of element: AXUIElement) -> [AXUIElement] {
  var value: CFTypeRef?
  guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &value) == .success
  else { return [] }
  return (value as? [AXUIElement]) ?? []
}

func walk(
  _ element: AXUIElement,
  depth: Int,
  seen: inout Int,
  roles: inout [String: RoleCount]
) {
  if seen >= maxNodes || depth > maxDepth { return }
  seen += 1
  let role = stringAttr(element, kAXRoleAttribute as String) ?? "unknown"
  var record = roles[role] ?? RoleCount()
  record.count += 1
  if boolAttr(element, kAXValueAttribute as String) { record.withValue += 1 }
  if isSettable(element, kAXValueAttribute as String) { record.valueSettable += 1 }
  if boolAttr(element, kAXSelectedTextAttribute as String) { record.withSelectedText += 1 }
  roles[role] = record
  if depth == maxDepth { return }
  for child in children(of: element) {
    walk(child, depth: depth + 1, seen: &seen, roles: &roles)
  }
}

func windowTitles(_ application: AXUIElement) -> [String] {
  var value: CFTypeRef?
  guard
    AXUIElementCopyAttributeValue(application, kAXWindowsAttribute as CFString, &value) == .success,
    let windows = value as? [AXUIElement]
  else { return [] }
  return windows.compactMap { window in
    guard let title = stringAttr(window, kAXTitleAttribute as String), !title.isEmpty else {
      return nil
    }
    return title.count > 80 ? String(title.prefix(80)) + "…" : title
  }
}

func interesting(_ app: NSRunningApplication) -> Bool {
  guard app.activationPolicy == .regular else { return false }
  let bundle = app.bundleIdentifier ?? ""
  return bundle == "com.openai.chat" || bundle == "com.todesktop.230313mzl4w4u92" || bundle == "com.anthropic.claudefordesktop"
}

print("trusted \(trusted)")
print("prompt \(prompt)")
let matches = NSWorkspace.shared.runningApplications.filter(interesting)
if matches.isEmpty {
  print("matches 0")
}
for app in matches {
  let name = app.localizedName ?? ""
  let bundle = app.bundleIdentifier ?? ""
  let bundlePath = app.bundleURL?.path ?? ""
  let executablePath = app.executableURL?.path ?? ""
  print("app name=\(name) bundle=\(bundle) pid=\(app.processIdentifier)")
  print("bundleURL \(bundlePath)")
  print("executable \(executablePath)")
  guard trusted else { continue }
  let application = AXUIElementCreateApplication(app.processIdentifier)
  var seen = 0
  var roles: [String: RoleCount] = [:]
  walk(application, depth: 0, seen: &seen, roles: &roles)
  print("nodes \(seen) truncated \(seen >= maxNodes)")
  let titles = windowTitles(application)
  print("windows \(titles.count)")
  for title in titles.prefix(8) {
    print("window \(title)")
  }
  for role in roles.keys.sorted() {
    let record = roles[role] ?? RoleCount()
    print(
      "role \(role) count=\(record.count) valued=\(record.withValue) settable=\(record.valueSettable) selected=\(record.withSelectedText)"
    )
  }
}
