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
  let application: String
  let accountSession: String
  let nativeControl: String
  let workspace: String
  let conversationAccess: String
  let localMcp: String
  let mcpToolExecution: String
  let sharedMemory: String
  let aiFunctionality: String
  let capabilities: [ProviderCapabilityLine]
  let technicalDetails: [ProviderCapabilityLine]
  let canOpenNativeApplication: Bool
  let canManagePermissions: Bool
}

struct ProviderConnectionInput {
  var accessibilityTrusted: Bool
  var chatgptInstalled: Bool
  var chatgptRunning: Bool
  var cursorInstalled: Bool
  var cursorRunning: Bool
  var claudeInstalled: Bool
  var claudeRunning: Bool
  var chatgptSession: AccountSessionRecord
  var cursorSession: AccountSessionRecord
  var claudeSession: AccountSessionRecord
  var grokSession: AccountSessionRecord
  var cursorHandshakeRecorded: Bool
  var cursorToolsDiscovered: Bool
  var cursorToolExecuted: Bool
  var cursorRetrievalRecorded: Bool
  var claudeHandshakeRecorded: Bool
  var claudeToolsDiscovered: Bool
  var claudeToolExecuted: Bool
  var claudeRetrievalRecorded: Bool
  var chatgptNameStored: Bool
  var cursorFolderStored: Bool
  var cursorFolderPresent: Bool
  var chatgptConversationLinked: Bool
}

enum ProviderCatalog {
  static func cards(_ input: ProviderConnectionInput) -> [ProviderAccountCard] {
    [
      chatgptCard(input),
      cursorCard(input),
      claudeCard(input),
      grokCard(input),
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

  static func placeholderSession(_ provider: String) -> AccountSessionRecord {
    AccountSessionRecord(
      provider: provider,
      state: .unknown,
      method: "none",
      evidenceType: "not_checked",
      verifiedAt: "",
      confidence: "none",
      lastSuccessfulAt: nil,
      limitations: "Account session has not been checked yet."
    )
  }

  private static func chatgptCard(_ input: ProviderConnectionInput) -> ProviderAccountCard {
    let application = applicationStatus(installed: input.chatgptInstalled, running: input.chatgptRunning)
    let nativeControl = nativeControlStatus(installed: input.chatgptInstalled, accessibilityTrusted: input.accessibilityTrusted)
    let workspace = input.chatgptNameStored ? "Name stored" : "Not linked"
    return ProviderAccountCard(
      provider: .chatgpt,
      displayName: "ChatGPT",
      application: application,
      accountSession: input.chatgptSession.display,
      nativeControl: nativeControl,
      workspace: workspace,
      conversationAccess: input.chatgptConversationLinked ? "Conversation linked" : "Conversation not linked",
      localMcp: "Unsupported",
      mcpToolExecution: "Unsupported",
      sharedMemory: "Not verified",
      aiFunctionality: "Not verified",
      capabilities: [
        ProviderCapabilityLine(name: "Third-party account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: input.chatgptInstalled ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Projects", status: "User-assisted"),
        ProviderCapabilityLine(name: "Conversations", status: "User-assisted"),
        ProviderCapabilityLine(name: "Local MCP", status: "Unsupported"),
        ProviderCapabilityLine(name: "Shared memory", status: "User-assisted"),
      ],
      technicalDetails: sessionDetails(input.chatgptSession) + [
        ProviderCapabilityLine(name: "Third-party OAuth", status: "Unavailable. ContextBridge is not a registered Sign in with ChatGPT client."),
        ProviderCapabilityLine(name: "CLI login", status: "Not used. CLI authentication is not the desktop account session."),
        ProviderCapabilityLine(name: "AI execution", status: "Not checked. Connection verification does not send a message."),
      ],
      canOpenNativeApplication: input.chatgptInstalled,
      canManagePermissions: input.chatgptInstalled && !input.accessibilityTrusted
    )
  }

  private static func cursorCard(_ input: ProviderConnectionInput) -> ProviderAccountCard {
    let application = applicationStatus(installed: input.cursorInstalled, running: input.cursorRunning)
    let nativeControl = nativeControlStatus(installed: input.cursorInstalled, accessibilityTrusted: input.accessibilityTrusted)
    let workspace: String
    if input.cursorFolderPresent {
      workspace = "Folder present"
    } else if input.cursorFolderStored {
      workspace = "Folder missing"
    } else {
      workspace = "Not linked"
    }
    return ProviderAccountCard(
      provider: .cursor,
      displayName: "Cursor",
      application: application,
      accountSession: input.cursorSession.display,
      nativeControl: nativeControl,
      workspace: workspace,
      conversationAccess: "Unsupported",
      localMcp: mcpConnection(handshake: input.cursorHandshakeRecorded),
      mcpToolExecution: mcpToolStatus(
        handshake: input.cursorHandshakeRecorded,
        toolsDiscovered: input.cursorToolsDiscovered,
        toolExecuted: input.cursorToolExecuted
      ),
      sharedMemory: input.cursorRetrievalRecorded ? "Retrieval verified" : "Not verified",
      aiFunctionality: "Not verified",
      capabilities: [
        ProviderCapabilityLine(name: "Third-party account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: input.cursorInstalled ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Workspace", status: "User-assisted"),
        ProviderCapabilityLine(name: "Agent conversation", status: "Unsupported"),
        ProviderCapabilityLine(name: "Local MCP", status: mcpConnection(handshake: input.cursorHandshakeRecorded)),
        ProviderCapabilityLine(name: "Shared memory", status: input.cursorRetrievalRecorded ? "Retrieval verified" : "Not verified"),
      ],
      technicalDetails: sessionDetails(input.cursorSession) + [
        ProviderCapabilityLine(name: "Third-party OAuth", status: "Unavailable. Partner Cursor OAuth is not open to ContextBridge."),
        ProviderCapabilityLine(name: "CLI login", status: "Not used. CLI authentication is not the desktop account session."),
        ProviderCapabilityLine(name: "MCP handshake", status: "A handshake is not consumer account authentication."),
        ProviderCapabilityLine(name: "AI execution", status: "Not checked. Connection verification does not send a message."),
      ],
      canOpenNativeApplication: input.cursorInstalled,
      canManagePermissions: input.cursorInstalled && !input.accessibilityTrusted
    )
  }

  private static func claudeCard(_ input: ProviderConnectionInput) -> ProviderAccountCard {
    let application = applicationStatus(installed: input.claudeInstalled, running: input.claudeRunning)
    return ProviderAccountCard(
      provider: .claude,
      displayName: "Claude",
      application: application,
      accountSession: input.claudeSession.display,
      nativeControl: input.claudeInstalled ? "Available" : "Setup required",
      workspace: "Unsupported",
      conversationAccess: "User-assisted",
      localMcp: mcpConnection(handshake: input.claudeHandshakeRecorded),
      mcpToolExecution: mcpToolStatus(
        handshake: input.claudeHandshakeRecorded,
        toolsDiscovered: input.claudeToolsDiscovered,
        toolExecuted: input.claudeToolExecuted
      ),
      sharedMemory: input.claudeRetrievalRecorded ? "Retrieval verified" : "Not verified",
      aiFunctionality: "Not verified",
      capabilities: [
        ProviderCapabilityLine(name: "Third-party account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native application", status: input.claudeInstalled ? "Available" : "Setup required"),
        ProviderCapabilityLine(name: "Projects", status: "Unsupported"),
        ProviderCapabilityLine(name: "Conversations", status: "User-assisted"),
        ProviderCapabilityLine(name: "Local MCP", status: mcpConnection(handshake: input.claudeHandshakeRecorded)),
        ProviderCapabilityLine(name: "Shared memory", status: input.claudeRetrievalRecorded ? "Retrieval verified" : "Not verified"),
      ],
      technicalDetails: sessionDetails(input.claudeSession) + [
        ProviderCapabilityLine(name: "Third-party OAuth", status: "Unavailable. Sign in with Claude is not registered for ContextBridge."),
        ProviderCapabilityLine(name: "CLI login", status: "Not used. CLI authentication is not the desktop account session."),
        ProviderCapabilityLine(name: "MCP handshake", status: "A handshake is not consumer account authentication."),
        ProviderCapabilityLine(name: "AI execution", status: "Not checked. Connection verification does not send a message."),
      ],
      canOpenNativeApplication: input.claudeInstalled,
      canManagePermissions: false
    )
  }

  private static func grokCard(_ input: ProviderConnectionInput) -> ProviderAccountCard {
    ProviderAccountCard(
      provider: .grok,
      displayName: "Grok",
      application: "Not installed",
      accountSession: input.grokSession.display,
      nativeControl: "Unavailable",
      workspace: "Unsupported",
      conversationAccess: "Unsupported",
      localMcp: "Unsupported",
      mcpToolExecution: "Unsupported",
      sharedMemory: "Unsupported",
      aiFunctionality: "Not verified",
      capabilities: [
        ProviderCapabilityLine(name: "Third-party account authentication", status: "Unsupported"),
        ProviderCapabilityLine(name: "Native chat application", status: "Unsupported"),
        ProviderCapabilityLine(name: "Projects", status: "Unsupported"),
        ProviderCapabilityLine(name: "Conversations", status: "Unsupported"),
        ProviderCapabilityLine(name: "Local MCP", status: "Unsupported"),
        ProviderCapabilityLine(name: "Shared memory", status: "Unsupported"),
      ],
      technicalDetails: sessionDetails(input.grokSession) + [
        ProviderCapabilityLine(name: "Third-party OAuth", status: "Unavailable. No official consumer Grok account connection is available."),
        ProviderCapabilityLine(name: "Product distinction", status: "Grok Bot and Grok Build are different products."),
      ],
      canOpenNativeApplication: false,
      canManagePermissions: false
    )
  }

  private static func sessionDetails(_ session: AccountSessionRecord) -> [ProviderCapabilityLine] {
    var lines = [
      ProviderCapabilityLine(name: "Verification method", status: session.method),
      ProviderCapabilityLine(name: "Evidence", status: session.evidenceType),
      ProviderCapabilityLine(name: "Confidence", status: session.confidence),
      ProviderCapabilityLine(name: "Limitation", status: session.limitations),
    ]
    if let last = session.lastSuccessfulAt, !last.isEmpty {
      lines.append(ProviderCapabilityLine(name: "Last successful verification", status: last))
    }
    return lines
  }

  private static func applicationStatus(installed: Bool, running: Bool) -> String {
    if !installed { return "Not installed" }
    if running { return "Running" }
    return "Installed"
  }

  private static func nativeControlStatus(installed: Bool, accessibilityTrusted: Bool) -> String {
    if !installed { return "Setup required" }
    if !accessibilityTrusted { return "Permission required" }
    return "Authorized"
  }

  private static func mcpConnection(handshake: Bool) -> String {
    handshake ? "Connected" : "Not connected"
  }

  private static func mcpToolStatus(handshake: Bool, toolsDiscovered: Bool, toolExecuted: Bool) -> String {
    if toolExecuted { return "Verified" }
    if toolsDiscovered { return "Discovery recorded" }
    if handshake { return "Handshake recorded" }
    return "Not verified"
  }
}
