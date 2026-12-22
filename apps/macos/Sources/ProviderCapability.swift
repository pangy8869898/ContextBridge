import AppKit
import Foundation

enum ProviderId: String, CaseIterable, Identifiable {
  case chatgpt
  case cursor
  case claude
  case grok

  var id: String { rawValue }
}

struct ProviderCapabilityLine: Equatable {
  let name: String
  let status: String
}

struct ProviderAccountCard: Equatable, Identifiable {
  var id: String { provider.rawValue }
  let provider: ProviderId
  let displayName: String
  let accountAuthentication: String
  let nativeDetection: String
  let nativeConnection: String
  let capabilities: [ProviderCapabilityLine]
  let permissions: String
  let projectAccess: String
  let conversationAccess: String
  let sharedMemory: String
  let canOpenNativeApplication: Bool
  let canManagePermissions: Bool
}

enum ProviderCatalog {
  static func cards(
    accessibilityTrusted: Bool,
    chatgptInstalled: Bool,
    chatgptRunning: Bool,
    cursorInstalled: Bool,
    cursorRunning: Bool,
    claudeInstalled: Bool,
    claudeRunning: Bool,
    cursorHandshakeRecorded: Bool,
    claudeHandshakeRecorded: Bool,
    chatgptProjectLinked: Bool,
    cursorFolderLinked: Bool,
    chatgptConversationLinked: Bool
  ) -> [ProviderAccountCard] {
    [
      chatgptCard(
        accessibilityTrusted: accessibilityTrusted,
        installed: chatgptInstalled,
        running: chatgptRunning,
        projectLinked: chatgptProjectLinked,
        conversationLinked: chatgptConversationLinked
      ),
      cursorCard(
        accessibilityTrusted: accessibilityTrusted,
        installed: cursorInstalled,
        running: cursorRunning,
        handshakeRecorded: cursorHandshakeRecorded,
        folderLinked: cursorFolderLinked
      ),
      claudeCard(
        installed: claudeInstalled,
        running: claudeRunning,
        handshakeRecorded: claudeHandshakeRecorded
      ),
      grokCard(),
    ]
  }

  static func isDevelopmentProject(_ name: String) -> Bool {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.hasPrefix("CB ")
      || trimmed.hasPrefix("Alpha cycle")
      || trimmed.hasPrefix("Native handoff")
      || trimmed.localizedCaseInsensitiveContains("disposable")
  }

  static func claudeInstalled() -> Bool {
    FileManager.default.fileExists(atPath: "/Applications/Claude.app")
      || NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.anthropic.claudefordesktop") != nil
  }

  static func claudeRunning() -> Bool {
    NSWorkspace.shared.runningApplications.contains { $0.bundleIdentifier == "com.anthropic.claudefordesktop" }
  }

  private static func chatgptCard(
    accessibilityTrusted: Bool,
    installed: Bool,
    running: Bool,
    projectLinked: Bool,
    conversationLinked: Bool
  ) -> ProviderAccountCard {
    ProviderAccountCard(
      provider: .chatgpt,
      displayName: "ChatGPT",
      accountAuthentication: "Unavailable",
      nativeDetection: detection(installed: installed, running: running),
      nativeConnection: nativeConnection(installed: installed, accessibilityTrusted: accessibilityTrusted),
      capabilities: [
        ProviderCapabilityLine(name: "Account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: installed ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Projects", status: "User-assisted"),
        ProviderCapabilityLine(name: "Conversations", status: "User-assisted"),
        ProviderCapabilityLine(name: "Local MCP", status: "Unsupported"),
        ProviderCapabilityLine(name: "Shared memory", status: "Available"),
      ],
      permissions: accessibilityTrusted ? "Accessibility granted" : "Permission required",
      projectAccess: projectLinked ? "Project linked" : "Project not linked",
      conversationAccess: conversationLinked ? "Conversation linked" : "Conversation not linked",
      sharedMemory: "Available",
      canOpenNativeApplication: installed,
      canManagePermissions: !accessibilityTrusted
    )
  }

  private static func cursorCard(
    accessibilityTrusted: Bool,
    installed: Bool,
    running: Bool,
    handshakeRecorded: Bool,
    folderLinked: Bool
  ) -> ProviderAccountCard {
    ProviderAccountCard(
      provider: .cursor,
      displayName: "Cursor",
      accountAuthentication: "Unavailable",
      nativeDetection: detection(installed: installed, running: running),
      nativeConnection: cursorConnection(
        installed: installed,
        accessibilityTrusted: accessibilityTrusted,
        handshakeRecorded: handshakeRecorded
      ),
      capabilities: [
        ProviderCapabilityLine(name: "Account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: installed ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Workspace", status: "User-assisted"),
        ProviderCapabilityLine(name: "Agent conversation", status: "Unsupported"),
        ProviderCapabilityLine(name: "Local MCP", status: handshakeRecorded ? "Connected" : "Available"),
        ProviderCapabilityLine(name: "Shared memory", status: handshakeRecorded ? "Available" : "Setup required"),
      ],
      permissions: accessibilityTrusted ? "Accessibility granted" : "Permission required",
      projectAccess: folderLinked ? "Project linked" : "Project not linked",
      conversationAccess: "Unsupported",
      sharedMemory: handshakeRecorded ? "Available" : "Setup required",
      canOpenNativeApplication: installed,
      canManagePermissions: !accessibilityTrusted
    )
  }

  private static func claudeCard(
    installed: Bool,
    running: Bool,
    handshakeRecorded: Bool
  ) -> ProviderAccountCard {
    ProviderAccountCard(
      provider: .claude,
      displayName: "Claude",
      accountAuthentication: "Unavailable",
      nativeDetection: detection(installed: installed, running: running),
      nativeConnection: installed ? "Native application available" : "Setup required",
      capabilities: [
        ProviderCapabilityLine(name: "Account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: installed ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Projects", status: "Unsupported"),
        ProviderCapabilityLine(name: "Conversations", status: "User-assisted"),
        ProviderCapabilityLine(name: "Local MCP", status: handshakeRecorded ? "Connected" : "Available"),
        ProviderCapabilityLine(name: "Shared memory", status: handshakeRecorded ? "Available" : "Setup required"),
      ],
      permissions: "Not required for account status",
      projectAccess: "Unsupported",
      conversationAccess: "User-assisted",
      sharedMemory: handshakeRecorded ? "Available" : "Setup required",
      canOpenNativeApplication: installed,
      canManagePermissions: false
    )
  }

  private static func grokCard() -> ProviderAccountCard {
    ProviderAccountCard(
      provider: .grok,
      displayName: "Grok",
      accountAuthentication: "Unavailable",
      nativeDetection: "Not installed",
      nativeConnection: "Unsupported",
      capabilities: [
        ProviderCapabilityLine(name: "Account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native chat application", status: "Unsupported"),
        ProviderCapabilityLine(name: "Projects", status: "Unsupported"),
        ProviderCapabilityLine(name: "Conversations", status: "Unsupported"),
        ProviderCapabilityLine(name: "Local MCP", status: "Unsupported"),
        ProviderCapabilityLine(name: "Shared memory", status: "Unsupported"),
      ],
      permissions: "None",
      projectAccess: "Unsupported",
      conversationAccess: "Unsupported",
      sharedMemory: "Unsupported",
      canOpenNativeApplication: false,
      canManagePermissions: false
    )
  }

  private static func detection(installed: Bool, running: Bool) -> String {
    if !installed { return "Not installed" }
    if running { return "Installed" }
    return "Installed"
  }

  private static func nativeConnection(installed: Bool, accessibilityTrusted: Bool) -> String {
    if !installed { return "Setup required" }
    if !accessibilityTrusted { return "Permission required" }
    return "Available"
  }

  private static func cursorConnection(
    installed: Bool,
    accessibilityTrusted: Bool,
    handshakeRecorded: Bool
  ) -> String {
    if handshakeRecorded { return "Connected" }
    return nativeConnection(installed: installed, accessibilityTrusted: accessibilityTrusted)
  }
}
