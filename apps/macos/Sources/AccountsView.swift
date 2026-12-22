import AppKit
import SwiftUI

struct AccountsView: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text("Connections")
          .font(.largeTitle.weight(.semibold))
        Text("Application, account session, native control, MCP, and shared memory are checked separately. A running application is not a signed-in account.")
          .foregroundStyle(.secondary)
        if !model.notice.isEmpty {
          Text(model.notice)
            .font(.callout)
            .foregroundStyle(.secondary)
            .textSelection(.enabled)
        }
        ForEach(cards) { card in
          connectionCard(card)
        }
      }
      .padding(24)
      .frame(maxWidth: 760, alignment: .leading)
    }
    .onAppear {
      model.refreshAccountSessions()
    }
  }

  private var cards: [ProviderAccountCard] {
    let cursor = model.clientStatus["cursor"]
    let claude = model.clientStatus["claude-desktop"]
    let folder = model.cursorFolderPath()
    return ProviderCatalog.cards(
      ProviderConnectionInput(
        accessibilityTrusted: model.accessibility == "trusted",
        chatgptInstalled: NativePresence.isInstalled(.chatgpt),
        chatgptRunning: NativePresence.isRunning(.chatgpt),
        cursorInstalled: NativePresence.isInstalled(.cursor),
        cursorRunning: NativePresence.isRunning(.cursor),
        claudeInstalled: ProviderCatalog.claudeInstalled(),
        claudeRunning: ProviderCatalog.claudeRunning(),
        chatgptSession: model.accountSession(for: "chatgpt"),
        cursorSession: model.accountSession(for: "cursor"),
        claudeSession: model.accountSession(for: "claude"),
        grokSession: model.accountSession(for: "grok"),
        cursorHandshakeRecorded: cursor?.handshakeAt != nil,
        cursorToolsDiscovered: cursor?.toolsDiscovered == true,
        cursorToolExecuted: cursor?.lastToolName != nil,
        cursorRetrievalRecorded: cursor?.retrievalRecorded == true,
        claudeHandshakeRecorded: claude?.handshakeAt != nil,
        claudeToolsDiscovered: claude?.toolsDiscovered == true,
        claudeToolExecuted: claude?.lastToolName != nil,
        claudeRetrievalRecorded: claude?.retrievalRecorded == true,
        chatgptNameStored: model.chatgptProjectName() != nil,
        cursorFolderStored: folder != nil,
        cursorFolderPresent: folder.map { FileManager.default.fileExists(atPath: $0) } ?? false,
        chatgptConversationLinked: model.linkedBinding("chatgpt") != nil
      )
    )
  }

  private func connectionCard(_ card: ProviderAccountCard) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(card.displayName)
        .font(.title2.weight(.semibold))
      labeled("Application", card.application)
      labeled("Account session", card.accountSession)
      labeled("Native control", card.nativeControl)
      labeled("Workspace", card.workspace)
      labeled("Conversation", card.conversationAccess)
      labeled("Local MCP", card.localMcp)
      labeled("MCP tool execution", card.mcpToolExecution)
      labeled("Shared memory", card.sharedMemory)
      labeled("AI functionality", card.aiFunctionality)
      DisclosureGroup("Technical details") {
        ForEach(card.technicalDetails, id: \.name) { line in
          labeled(line.name, line.status)
        }
        ForEach(card.capabilities, id: \.name) { line in
          labeled(line.name, line.status)
        }
      }
      HStack {
        if card.canOpenNativeApplication {
          Button("Open Native Application") { openNative(card.provider) }
        }
        Button("Verify Connection") {
          Task { await model.verifyConnection(card.provider) }
        }
        if card.canManagePermissions {
          Button("Manage Permissions") { model.openAccessibilitySettings() }
        }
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
        .multilineTextAlignment(.trailing)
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
    Task {
      try? await Task.sleep(nanoseconds: 800_000_000)
      model.refreshAccountSessions()
    }
  }
}
