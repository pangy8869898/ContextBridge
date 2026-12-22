import Foundation

@main
enum ProviderCapabilityCheck {
  static func main() {
    let unknown = ProviderCatalog.placeholderSession("chatgpt")
    let cards = ProviderCatalog.cards(
      ProviderConnectionInput(
        accessibilityTrusted: false,
        chatgptInstalled: true,
        chatgptRunning: true,
        cursorInstalled: true,
        cursorRunning: true,
        claudeInstalled: true,
        claudeRunning: false,
        chatgptSession: unknown,
        cursorSession: ProviderCatalog.placeholderSession("cursor"),
        claudeSession: ProviderCatalog.placeholderSession("claude"),
        grokSession: ProviderCatalog.placeholderSession("grok"),
        cursorHandshakeRecorded: false,
        cursorToolsDiscovered: false,
        cursorToolExecuted: false,
        cursorRetrievalRecorded: false,
        claudeHandshakeRecorded: false,
        claudeToolsDiscovered: false,
        claudeToolExecuted: false,
        claudeRetrievalRecorded: false,
        chatgptNameStored: true,
        cursorFolderStored: false,
        cursorFolderPresent: false,
        chatgptConversationLinked: false
      )
    )
    precondition(cards.map(\.displayName) == ["ChatGPT", "Cursor", "Claude", "Grok"])
    for card in cards {
      precondition(card.accountSession != "Signed in")
      precondition(card.aiFunctionality == "Not verified")
    }
    let chatgpt = cards[0]
    precondition(chatgpt.application == "Running")
    precondition(chatgpt.nativeControl == "Permission required")
    precondition(chatgpt.workspace == "Name stored")
    precondition(chatgpt.conversationAccess == "Conversation not linked")
    precondition(chatgpt.canOpenNativeApplication)
    precondition(chatgpt.canManagePermissions)
    precondition(chatgpt.localMcp == "Unsupported")
    precondition(chatgpt.sharedMemory == "Not verified")
    let cursor = cards[1]
    precondition(cursor.conversationAccess == "Unsupported")
    precondition(cursor.workspace == "Not linked")
    precondition(cursor.sharedMemory == "Not verified")
    precondition(cursor.localMcp == "Not connected")
    let grok = cards[3]
    precondition(!grok.canOpenNativeApplication)
    precondition(grok.nativeControl == "Unavailable")
    precondition(grok.localMcp == "Unsupported")
    let handshakeCards = ProviderCatalog.cards(
      ProviderConnectionInput(
        accessibilityTrusted: false,
        chatgptInstalled: true,
        chatgptRunning: true,
        cursorInstalled: true,
        cursorRunning: true,
        claudeInstalled: true,
        claudeRunning: true,
        chatgptSession: unknown,
        cursorSession: ProviderCatalog.placeholderSession("cursor"),
        claudeSession: ProviderCatalog.placeholderSession("claude"),
        grokSession: ProviderCatalog.placeholderSession("grok"),
        cursorHandshakeRecorded: true,
        cursorToolsDiscovered: true,
        cursorToolExecuted: false,
        cursorRetrievalRecorded: false,
        claudeHandshakeRecorded: true,
        claudeToolsDiscovered: false,
        claudeToolExecuted: false,
        claudeRetrievalRecorded: false,
        chatgptNameStored: true,
        cursorFolderStored: true,
        cursorFolderPresent: true,
        chatgptConversationLinked: false
      )
    )
    let cursorHandshake = handshakeCards[1]
    precondition(cursorHandshake.nativeControl == "Permission required")
    precondition(cursorHandshake.sharedMemory == "Not verified")
    precondition(cursorHandshake.localMcp == "Connected")
    precondition(cursorHandshake.mcpToolExecution == "Discovery recorded")
    precondition(cursorHandshake.workspace == "Folder present")
    precondition(handshakeCards[2].sharedMemory == "Not verified")
    precondition(handshakeCards[2].localMcp == "Connected")
    precondition(handshakeCards[2].application == "Running")
    let retrieved = ProviderCatalog.cards(
      ProviderConnectionInput(
        accessibilityTrusted: true,
        chatgptInstalled: true,
        chatgptRunning: true,
        cursorInstalled: true,
        cursorRunning: true,
        claudeInstalled: true,
        claudeRunning: true,
        chatgptSession: AccountSessionRecord(
          provider: "chatgpt",
          state: .signedIn,
          method: "native_menu",
          evidenceType: "application_menu_log_out",
          verifiedAt: "2026-12-22T00:00:00Z",
          confidence: "high",
          lastSuccessfulAt: "2026-12-22T00:00:00Z",
          limitations: "Identity was not recorded."
        ),
        cursorSession: ProviderCatalog.placeholderSession("cursor"),
        claudeSession: ProviderCatalog.placeholderSession("claude"),
        grokSession: ProviderCatalog.placeholderSession("grok"),
        cursorHandshakeRecorded: true,
        cursorToolsDiscovered: true,
        cursorToolExecuted: true,
        cursorRetrievalRecorded: true,
        claudeHandshakeRecorded: true,
        claudeToolsDiscovered: true,
        claudeToolExecuted: true,
        claudeRetrievalRecorded: true,
        chatgptNameStored: true,
        cursorFolderStored: true,
        cursorFolderPresent: true,
        chatgptConversationLinked: false
      )
    )
    precondition(retrieved[0].accountSession == "Signed in")
    precondition(retrieved[0].nativeControl == "Authorized")
    precondition(retrieved[1].sharedMemory == "Retrieval verified")
    precondition(retrieved[1].mcpToolExecution == "Verified")
    precondition(ProviderCatalog.isDevelopmentProject("CB switch A 2026-12-22"))
    precondition(!ProviderCatalog.isDevelopmentProject("Thesis notes"))
    print("provider-capability-ok")
  }
}
