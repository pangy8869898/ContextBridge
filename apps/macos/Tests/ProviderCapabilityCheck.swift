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
    let cursor = cards[1]
    precondition(cursor.conversationAccess == "Unsupported")
    precondition(cursor.projectAccess == "Project not linked")
    precondition(cursor.sharedMemory == "Setup required")
    let grok = cards[3]
    precondition(!grok.canOpenNativeApplication)
    precondition(grok.nativeConnection == "Unsupported")
    precondition(ProviderCatalog.isDevelopmentProject("CB switch A 2026-12-22"))
    precondition(!ProviderCatalog.isDevelopmentProject("Thesis notes"))
    print("provider-capability-ok")
  }
}
