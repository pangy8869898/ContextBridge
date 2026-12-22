import AppKit
import SwiftUI

struct AccountsView: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("Accounts")
          .font(.largeTitle.weight(.semibold))
        Text("Account authentication and native application connection are separate. A running application is not a connected account.")
          .foregroundStyle(.secondary)
        if !model.notice.isEmpty {
          Text(model.notice)
            .font(.callout)
            .foregroundStyle(.secondary)
            .textSelection(.enabled)
        }
        ForEach(cards) { card in
          accountCard(card)
        }
      }
      .padding(24)
      .frame(maxWidth: 760, alignment: .leading)
    }
  }

  private var cards: [ProviderAccountCard] {
    ProviderCatalog.cards(
      accessibilityTrusted: model.accessibility == "trusted",
      chatgptInstalled: NativePresence.isInstalled(.chatgpt),
      chatgptRunning: NativePresence.isRunning(.chatgpt),
      cursorInstalled: NativePresence.isInstalled(.cursor),
      cursorRunning: NativePresence.isRunning(.cursor),
      claudeInstalled: ProviderCatalog.claudeInstalled(),
      claudeRunning: ProviderCatalog.claudeRunning(),
      cursorHandshakeRecorded: model.clientStatus["cursor"]?.handshakeAt != nil,
      claudeHandshakeRecorded: model.clientStatus["claude-desktop"]?.handshakeAt != nil,
      chatgptProjectLinked: model.chatgptProjectName() != nil,
      cursorFolderLinked: model.cursorFolderPath() != nil,
      chatgptConversationLinked: model.linkedBinding("chatgpt") != nil
    )
  }

  private func accountCard(_ card: ProviderAccountCard) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text(card.displayName)
          .font(.title2.weight(.semibold))
        Spacer()
        Text(card.accountAuthentication)
          .foregroundStyle(.secondary)
      }
      labeled("Account authentication", card.accountAuthentication)
      labeled("Native application", card.nativeDetection)
      labeled("Native connection", card.nativeConnection)
      labeled("Permissions", card.permissions)
      labeled("Project access", card.projectAccess)
      labeled("Conversation access", card.conversationAccess)
      labeled("Local MCP", card.localMcp)
      labeled("Shared memory", card.sharedMemory)
      DisclosureGroup("Available capabilities") {
        ForEach(card.capabilities, id: \.name) { line in
          labeled(line.name, line.status)
        }
      }
      HStack {
        if card.canOpenNativeApplication {
          Button("Open Native Application") { openNative(card.provider) }
        }
        Button("Verify Connection") {
          Task { await model.refresh() }
          model.detectPermissions()
          model.notice = verifyNotice(card)
        }
        if card.canManagePermissions {
          Button("Manage Permissions") { model.openAccessibilitySettings() }
        }
      }
      if card.provider == .chatgpt || card.provider == .cursor {
        Text("Official third-party account authentication is unavailable. Connect the native application instead.")
          .font(.caption)
          .foregroundStyle(.secondary)
      } else if card.provider == .claude {
        Text("Sign in with Claude is not registered for ContextBridge. Native Claude Desktop can still be opened.")
          .font(.caption)
          .foregroundStyle(.secondary)
      } else {
        Text("No official consumer Grok account connection is available. Grok Bot and Grok Build are different products.")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
    }
    .padding(16)
    .background(.quaternary.opacity(0.35), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
  }

  private func labeled(_ title: String, _ value: String) -> some View {
    HStack(alignment: .firstTextBaseline) {
      Text(title)
        .foregroundStyle(.secondary)
      Spacer()
      Text(value)
    }
    .font(.callout)
  }

  private func openNative(_ provider: ProviderId) {
    switch provider {
    case .chatgpt:
      model.openAssociatedChatGPT()
    case .cursor:
      model.openAssociatedCursor()
    case .claude:
      if let url = NSWorkspace.shared.urlForApplication(withBundleIdentifier: "com.anthropic.claudefordesktop") {
        NSWorkspace.shared.openApplication(at: url, configuration: NSWorkspace.OpenConfiguration())
      }
    case .grok:
      break
    }
  }

  private func verifyNotice(_ card: ProviderAccountCard) -> String {
    "\(card.displayName) account authentication is unavailable. Native detection: \(card.nativeDetection). Native connection: \(card.nativeConnection). A running application is not a connected account."
  }
}
