import Foundation

@main
enum ProviderCapabilityCheck {
  static func main() {
    let cards = ProviderCatalog.cards(
      accessibilityTrusted: false,
      chatgptInstalled: true,
      chatgptRunning: true,
      cursorInstalled: true,
      cursorRunning: true,
      claudeInstalled: true,
      claudeRunning: false,
      cursorHandshakeRecorded: false,
      claudeHandshakeRecorded: false,
      chatgptProjectLinked: true,
      cursorFolderLinked: false,
      chatgptConversationLinked: false
    )
    precondition(cards.map(\.displayName) == ["ChatGPT", "Cursor", "Claude", "Grok"])
    for card in cards {
      precondition(card.accountAuthentication == "Unavailable")
      precondition(!card.nativeConnection.contains("Account connected"))
    }
    let chatgpt = cards[0]
    precondition(chatgpt.nativeDetection == "Installed")
    precondition(chatgpt.nativeConnection == "Permission required")
    precondition(chatgpt.projectAccess == "Project linked")
    precondition(chatgpt.conversationAccess == "Conversation not linked")
    precondition(chatgpt.canOpenNativeApplication)
    precondition(chatgpt.canManagePermissions)
    precondition(chatgpt.localMcp == "Unsupported")
    let cursor = cards[1]
    precondition(cursor.conversationAccess == "Unsupported")
    precondition(cursor.projectAccess == "Project not linked")
    precondition(cursor.sharedMemory == "Setup required")
    precondition(cursor.localMcp == "Available")
    let grok = cards[3]
    precondition(!grok.canOpenNativeApplication)
    precondition(grok.nativeConnection == "Unsupported")
    precondition(grok.localMcp == "Unsupported")
    let handshakeCards = ProviderCatalog.cards(
      accessibilityTrusted: false,
      chatgptInstalled: true,
      chatgptRunning: true,
      cursorInstalled: true,
      cursorRunning: true,
      claudeInstalled: true,
      claudeRunning: true,
      cursorHandshakeRecorded: true,
      claudeHandshakeRecorded: true,
      chatgptProjectLinked: true,
      cursorFolderLinked: false,
      chatgptConversationLinked: false
    )
    let cursorHandshake = handshakeCards[1]
    precondition(cursorHandshake.nativeConnection == "Permission required")
    precondition(cursorHandshake.permissions == "Permission required")
    precondition(cursorHandshake.sharedMemory == "Available")
    precondition(cursorHandshake.localMcp == "Connected")
    precondition(cursorHandshake.capabilities.contains { $0.name == "Local MCP" && $0.status == "Connected" })
    precondition(handshakeCards[2].sharedMemory == "Available")
    precondition(handshakeCards[2].localMcp == "Connected")
    precondition(handshakeCards[2].nativeConnection == "Native application available")
    precondition(ProviderCatalog.isDevelopmentProject("CB switch A 2026-12-22"))
    precondition(!ProviderCatalog.isDevelopmentProject("Thesis notes"))
    print("provider-capability-ok")
  }
}
