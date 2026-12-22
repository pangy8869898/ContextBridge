import Foundation

@main
enum ConversationMatchCheck {
  static func main() {
    let response = """
    Implement verified native composer insertion between the ChatGPT and Cursor desktop apps.
    Keep the original draft.
    Send was not pressed.
    """
    let needles = LatestResponse.conversationNeedles(response)
    expect(needles.count == 2, "long response uses a start and an ending")
    expect(
      LatestResponse.matchesConversation(
        "ChatGPT said:\nImplement verified native composer insertion between the ChatGPT and Cursor desktop apps.\nKeep the original draft.\nSend was not pressed.",
        needles: needles
      ),
      "split static texts still match"
    )
    expect(
      !LatestResponse.matchesConversation(
        "Implement verified native composer insertion between the ChatGPT and Cursor desktop apps.",
        needles: needles
      ),
      "a shared first line is not enough"
    )
    expect(
      LatestResponse.matchesConversation("Short reply.", needles: LatestResponse.conversationNeedles("Short reply.")),
      "short reply matches itself"
    )
    expect(ConversationIdentityParser.fromWindowTitle("ChatGPT") == nil, "window title is not an id")
    print("conversation-match-ok")
  }

  static func expect(_ condition: Bool, _ label: String) {
    if !condition {
      fputs("conversation-match-failed \(label)\n", stderr)
      exit(1)
    }
  }
}
