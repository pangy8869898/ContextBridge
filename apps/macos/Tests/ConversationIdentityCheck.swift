import Foundation

@main
enum ConversationIdentityCheck {
  static func main() {
    precondition(ConversationIdentityParser.fromWindowTitle("Project notes") == nil)
    let chatgpt = ConversationIdentityParser.parse(clientId: "chatgpt", raw: "https://chatgpt.com/c/thread-web-1")
    precondition(chatgpt?.conversationId == "thread-web-1")
    let grok = ConversationIdentityParser.parse(clientId: "grok", raw: "https://grok.com/chat/grok-thread-1")
    precondition(grok?.conversationId == "grok-thread-1")
    precondition(ConversationIdentityParser.parse(clientId: "grok", raw: "Project notes") == nil)
    precondition(ConversationIdentityParser.parse(clientId: "cursor", raw: "https://cursor.com") == nil)
    let chatgptStore = WebPanelStore.dataStore(for: "chatgpt")
    let grokStore = WebPanelStore.dataStore(for: "grok")
    precondition(chatgptStore !== grokStore)
    precondition(WebPanelStore.allowsNavigation(clientId: "chatgpt", url: URL(string: "https://auth.openai.com/authorize")!))
    precondition(WebPanelStore.allowsNavigation(clientId: "grok", url: URL(string: "https://accounts.x.ai/login")!))
    precondition(WebPanelStore.allowsNavigation(clientId: "grok", url: URL(string: "https://github.com/login/oauth/authorize")!))
    precondition(!WebPanelStore.allowsNavigation(clientId: "chatgpt", url: URL(string: "https://example.com/")!))
    precondition(!WebPanelStore.allowsNavigation(clientId: "grok", url: URL(string: "https://example.com/")!))
    print("conversation-identity-ok")
  }
}
