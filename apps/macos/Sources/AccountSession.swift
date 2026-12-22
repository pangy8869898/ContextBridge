import AppKit
import ApplicationServices
import Foundation

enum AccountSessionState: String, Codable, Equatable {
  case unknown
  case notVerified
  case signedIn
  case signedOut
  case authenticationRequired
  case verificationUnavailable
  case verificationFailed

  var display: String {
    switch self {
    case .unknown: return "Unknown"
    case .notVerified: return "Not verified"
    case .signedIn: return "Signed in"
    case .signedOut: return "Signed out"
    case .authenticationRequired: return "Authentication required"
    case .verificationUnavailable: return "Verification unavailable"
    case .verificationFailed: return "Verification failed"
    }
  }
}

struct AccountSessionRecord: Equatable, Codable {
  var provider: String
  var state: AccountSessionState
  var method: String
  var evidenceType: String
  var verifiedAt: String
  var confidence: String
  var lastSuccessfulAt: String?
  var limitations: String

  var display: String { state.display }
}

struct AccountSessionObservation: Equatable {
  var installed: Bool
  var running: Bool
  var accessibilityTrusted: Bool
  var appMenuLogOut: Bool
  var signInControlVisible: Bool
  var authenticationRequiredVisible: Bool
  var signOutControlVisible: Bool
  var inspectionFailed: Bool
}

enum AccountSessionClassifier {
  static func classify(
    provider: String,
    observation: AccountSessionObservation,
    previous: AccountSessionRecord? = nil,
    now: Date = Date()
  ) -> AccountSessionRecord {
    let stamp = iso8601(now)
    let lastSuccess = previous?.lastSuccessfulAt
    if observation.inspectionFailed {
      return record(
        provider: provider,
        state: .verificationFailed,
        method: "native_inspection",
        evidenceType: "inspection_error",
        verifiedAt: stamp,
        confidence: "none",
        lastSuccessfulAt: lastSuccess,
        limitations: "Native account inspection failed. No signed-in claim is made."
      )
    }
    if !observation.installed {
      return record(
        provider: provider,
        state: .notVerified,
        method: "installation",
        evidenceType: "application_missing",
        verifiedAt: stamp,
        confidence: "none",
        lastSuccessfulAt: lastSuccess,
        limitations: "The native application is not installed."
      )
    }
    if !observation.running {
      return record(
        provider: provider,
        state: .verificationUnavailable,
        method: "process",
        evidenceType: "application_not_running",
        verifiedAt: stamp,
        confidence: "none",
        lastSuccessfulAt: lastSuccess,
        limitations: "The native application is not running, so its account session cannot be inspected."
      )
    }
    if !observation.accessibilityTrusted {
      return record(
        provider: provider,
        state: .verificationUnavailable,
        method: "accessibility",
        evidenceType: "permission_required",
        verifiedAt: stamp,
        confidence: "none",
        lastSuccessfulAt: lastSuccess,
        limitations: "Accessibility is required to inspect native account menus and sign-in controls."
      )
    }
    if observation.authenticationRequiredVisible {
      return record(
        provider: provider,
        state: .authenticationRequired,
        method: "native_ui",
        evidenceType: "authentication_required_screen",
        verifiedAt: stamp,
        confidence: "high",
        lastSuccessfulAt: lastSuccess,
        limitations: "A native sign-in screen was visible. No identity was recorded."
      )
    }
    if observation.signInControlVisible && !observation.signOutControlVisible && !observation.appMenuLogOut {
      return record(
        provider: provider,
        state: .signedOut,
        method: "native_ui",
        evidenceType: "sign_in_control",
        verifiedAt: stamp,
        confidence: "high",
        lastSuccessfulAt: lastSuccess,
        limitations: "A native sign-in control was visible. No identity was recorded."
      )
    }
    if observation.appMenuLogOut || observation.signOutControlVisible {
      return record(
        provider: provider,
        state: .signedIn,
        method: observation.appMenuLogOut ? "native_menu" : "native_ui",
        evidenceType: observation.appMenuLogOut ? "application_menu_log_out" : "sign_out_control",
        verifiedAt: stamp,
        confidence: "high",
        lastSuccessfulAt: stamp,
        limitations: "A native sign-out control was visible. Identity, email, and subscription were not recorded."
      )
    }
    return record(
      provider: provider,
      state: .notVerified,
      method: "native_ui",
      evidenceType: "no_reliable_indicator",
      verifiedAt: stamp,
      confidence: "none",
      lastSuccessfulAt: lastSuccess,
      limitations: "No reliable signed-in or signed-out control was visible. An avatar, window, or composer is not proof."
    )
  }

  static func isAppleMenuLogout(_ title: String) -> Bool {
    let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.hasPrefix("Log Out ") && trimmed != "Log Out"
  }

  static func isApplicationMenuLogOut(_ title: String) -> Bool {
    let trimmed = title.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed == "Log Out" || trimmed == "Log out" || trimmed == "Sign Out" || trimmed == "Sign out"
  }

  static func isAuthenticationRequiredLabel(_ label: String) -> Bool {
    let value = label.trimmingCharacters(in: .whitespacesAndNewlines)
    return value.localizedCaseInsensitiveContains("Continue to sign in")
      || value.localizedCaseInsensitiveContains("Sign in with ChatGPT")
  }

  static func isSignInLabel(_ label: String) -> Bool {
    let value = label.trimmingCharacters(in: .whitespacesAndNewlines)
    if value.contains("@") { return false }
    return value == "Sign in" || value == "Sign In" || value == "Log in" || value == "Log In"
      || isAuthenticationRequiredLabel(value)
  }

  static func isSignOutLabel(_ label: String) -> Bool {
    isApplicationMenuLogOut(label)
  }

  private static func record(
    provider: String,
    state: AccountSessionState,
    method: String,
    evidenceType: String,
    verifiedAt: String,
    confidence: String,
    lastSuccessfulAt: String?,
    limitations: String
  ) -> AccountSessionRecord {
    AccountSessionRecord(
      provider: provider,
      state: state,
      method: method,
      evidenceType: evidenceType,
      verifiedAt: verifiedAt,
      confidence: confidence,
      lastSuccessfulAt: lastSuccessfulAt,
      limitations: limitations
    )
  }

  private static func iso8601(_ date: Date) -> String {
    ISO8601DateFormatter().string(from: date)
  }
}

enum AccountSessionStore {
  private static func key(_ provider: String) -> String {
    "contextbridge.accountSession.\(provider)"
  }

  static func load(_ provider: String) -> AccountSessionRecord? {
    guard let data = UserDefaults.standard.data(forKey: key(provider)) else { return nil }
    return try? JSONDecoder().decode(AccountSessionRecord.self, from: data)
  }

  static func save(_ record: AccountSessionRecord) {
    guard let data = try? JSONEncoder().encode(record) else { return }
    UserDefaults.standard.set(data, forKey: key(record.provider))
  }
}

enum AccountSessionInspector {
  static let chatgptBundles = ["com.openai.codex", "com.openai.chat"]
  static let cursorBundles = ["com.todesktop.230313mzl4w4u92"]
  static let claudeBundles = ["com.anthropic.claudefordesktop"]
  static let applicationMenuNames: Set<String> = [
    "ChatGPT", "ChatGPT Classic", "Cursor", "Grok Build", "Claude",
  ]

  static func inspectAll(accessibilityTrusted: Bool) -> [String: AccountSessionRecord] {
    var records: [String: AccountSessionRecord] = [:]
    for provider in ["chatgpt", "cursor", "claude", "grok"] {
      let record = inspect(provider: provider, accessibilityTrusted: accessibilityTrusted)
      AccountSessionStore.save(record)
      records[provider] = record
    }
    return records
  }

  static func inspect(provider: String, accessibilityTrusted: Bool) -> AccountSessionRecord {
    let previous = AccountSessionStore.load(provider)
    if provider == "grok" {
      return AccountSessionClassifier.classify(
        provider: provider,
        observation: AccountSessionObservation(
          installed: false,
          running: false,
          accessibilityTrusted: accessibilityTrusted,
          appMenuLogOut: false,
          signInControlVisible: false,
          authenticationRequiredVisible: false,
          signOutControlVisible: false,
          inspectionFailed: false
        ),
        previous: previous
      )
    }
    do {
      let observation = try observe(provider: provider, accessibilityTrusted: accessibilityTrusted)
      return AccountSessionClassifier.classify(provider: provider, observation: observation, previous: previous)
    } catch {
      return AccountSessionClassifier.classify(
        provider: provider,
        observation: AccountSessionObservation(
          installed: installed(provider),
          running: runningApplication(provider) != nil,
          accessibilityTrusted: accessibilityTrusted,
          appMenuLogOut: false,
          signInControlVisible: false,
          authenticationRequiredVisible: false,
          signOutControlVisible: false,
          inspectionFailed: true
        ),
        previous: previous
      )
    }
  }

  private static func observe(provider: String, accessibilityTrusted: Bool) throws -> AccountSessionObservation {
    let installed = installed(provider)
    let app = runningApplication(provider)
    var observation = AccountSessionObservation(
      installed: installed,
      running: app != nil,
      accessibilityTrusted: accessibilityTrusted,
      appMenuLogOut: false,
      signInControlVisible: false,
      authenticationRequiredVisible: false,
      signOutControlVisible: false,
      inspectionFailed: false
    )
    guard installed, let app, accessibilityTrusted else { return observation }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    AXUIElementSetMessagingTimeout(axApp, 0.35)
    _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    observation.appMenuLogOut = applicationMenuHasLogOut(axApp)
    let windowEvidence = windowSessionEvidence(axApp)
    observation.signInControlVisible = windowEvidence.signIn
    observation.authenticationRequiredVisible = windowEvidence.authenticationRequired
    observation.signOutControlVisible = windowEvidence.signOut
    return observation
  }

  private static func installed(_ provider: String) -> Bool {
    bundles(provider).contains { NSWorkspace.shared.urlForApplication(withBundleIdentifier: $0) != nil }
      || applicationPath(provider).contains { FileManager.default.fileExists(atPath: $0) }
  }

  private static func applicationPath(_ provider: String) -> [String] {
    switch provider {
    case "chatgpt": return ["/Applications/ChatGPT.app", "/Applications/ChatGPT Classic.app"]
    case "cursor": return ["/Applications/Cursor.app"]
    case "claude": return ["/Applications/Claude.app"]
    default: return []
    }
  }

  private static func bundles(_ provider: String) -> [String] {
    switch provider {
    case "chatgpt": return chatgptBundles
    case "cursor": return cursorBundles
    case "claude": return claudeBundles
    default: return []
    }
  }

  private static func runningApplication(_ provider: String) -> NSRunningApplication? {
    let ids = Set(bundles(provider))
    let running = NSWorkspace.shared.runningApplications.filter { app in
      guard let id = app.bundleIdentifier else { return false }
      return ids.contains(id)
    }
    if provider == "chatgpt" {
      return running.first { $0.bundleIdentifier == "com.openai.codex" } ?? running.first
    }
    return running.first
  }

  private static func applicationMenuHasLogOut(_ axApp: AXUIElement) -> Bool {
    var menuBarValue: AnyObject?
    guard AXUIElementCopyAttributeValue(axApp, kAXMenuBarAttribute as CFString, &menuBarValue) == .success,
          let menuBarValue
    else { return false }
    let menuBar = menuBarValue as! AXUIElement
    guard let items = children(menuBar) else { return false }
    for item in items {
      let title = string(item, kAXTitleAttribute as String) ?? ""
      if title == "Apple" { continue }
      guard applicationMenuNames.contains(title) else { continue }
      for menu in children(item) ?? [] {
        for entry in children(menu) ?? [] {
          let entryTitle = string(entry, kAXTitleAttribute as String) ?? ""
          if AccountSessionClassifier.isAppleMenuLogout(entryTitle) { continue }
          if AccountSessionClassifier.isApplicationMenuLogOut(entryTitle) { return true }
        }
      }
    }
    return false
  }

  private static func windowSessionEvidence(_ axApp: AXUIElement) -> (signIn: Bool, authenticationRequired: Bool, signOut: Bool) {
    var signIn = false
    var authenticationRequired = false
    var signOut = false
    let deadline = Date().addingTimeInterval(1.6)
    var nodes = 0
    for window in windows(axApp) {
      walk(window, depth: 0, nodes: &nodes, deadline: deadline) { label in
        if AccountSessionClassifier.isAuthenticationRequiredLabel(label) {
          authenticationRequired = true
          signIn = true
        } else if AccountSessionClassifier.isSignInLabel(label) {
          signIn = true
        } else if AccountSessionClassifier.isSignOutLabel(label) {
          signOut = true
        }
      }
      if nodes > 600 || Date() > deadline { break }
    }
    return (signIn, authenticationRequired, signOut)
  }

  private static func windows(_ axApp: AXUIElement) -> [AXUIElement] {
    var found: [AXUIElement] = []
    var value: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &value) == .success,
       let windows = value as? [AXUIElement]
    {
      found.append(contentsOf: windows)
    }
    return found
  }

  private static func walk(
    _ element: AXUIElement,
    depth: Int,
    nodes: inout Int,
    deadline: Date,
    visit: (String) -> Void
  ) {
    if nodes > 600 || depth > 14 || Date() > deadline { return }
    nodes += 1
    AXUIElementSetMessagingTimeout(element, 0.25)
    let labels = [
      string(element, kAXTitleAttribute as String),
      string(element, kAXDescriptionAttribute as String),
      string(element, kAXValueAttribute as String),
    ].compactMap { $0 }.filter { !$0.isEmpty && !$0.contains("@") }
    for label in labels { visit(label) }
    for child in children(element) ?? [] {
      walk(child, depth: depth + 1, nodes: &nodes, deadline: deadline, visit: visit)
    }
  }

  private static func children(_ element: AXUIElement) -> [AXUIElement]? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, kAXChildrenAttribute as CFString, &value) == .success else { return nil }
    return value as? [AXUIElement]
  }

  private static func string(_ element: AXUIElement, _ attribute: String) -> String? {
    var value: AnyObject?
    guard AXUIElementCopyAttributeValue(element, attribute as CFString, &value) == .success else { return nil }
    return value as? String
  }
}
