import Foundation

@main
enum ComposerInsertionCheck {
  static func main() {
    expect(ComposerDraft.isPlaceholder(.chatgpt, "Ask ChatGPT\n"), "chatgpt placeholder")
    expect(ComposerDraft.isPlaceholder(.chatgpt, "Ask ChatGPT"), "chatgpt placeholder without newline")
    expect(ComposerDraft.isPlaceholder(.chatgpt, "Ask ChatGPT "), "chatgpt placeholder space")
    expect(ComposerDraft.isPlaceholder(.cursor, "\n"), "cursor empty newline")
    expect(ComposerDraft.isPlaceholder(.cursor, "Send follow-up"), "cursor placeholder")
    expect(!ComposerDraft.isPlaceholder(.chatgpt, "keep this draft"), "real draft")
    expect(!ComposerDraft.isPlaceholder(.chatgpt, "  keep this draft  "), "draft with surrounding spaces")
    expect(ComposerDraft.draft(from: "Ask ChatGPT\n", destination: .chatgpt).isEmpty, "placeholder is not a draft")
    expect(ComposerDraft.draft(from: "keep this draft", destination: .chatgpt) == "keep this draft", "draft keeps original text")

    let multiline = "line 1\nline 2\n\ncafé 你好 🚀"
    expect(ComposerDraft.merged(draft: "", incoming: multiline) == multiline, "empty draft keeps incoming")
    expect(
      ComposerDraft.merged(draft: "keep this draft", incoming: multiline) == "keep this draft\n" + multiline,
      "draft is preserved as a prefix"
    )
    expect(
      ComposerDraft.merged(draft: "keep this draft\n", incoming: "next") == "keep this draft\nnext",
      "existing trailing newline is not doubled"
    )
    expect(
      ComposerDraft.merged(draft: "  keep spaces  ", incoming: "\tlead tab") == "  keep spaces  \n\tlead tab",
      "spaces and tabs in the draft are preserved"
    )
    expect(ComposerDraft.merged(draft: "same", incoming: "same") == "same", "identical incoming is not duplicated")

    expect(ComposerDraft.verify(draftBefore: "", incoming: "plain", observed: "plain"), "exact empty insert")
    expect(ComposerDraft.verify(draftBefore: "", incoming: "plain\n", observed: "plain"), "single trailing newline readback")
    expect(!ComposerDraft.verify(draftBefore: "", incoming: "plain\n\n", observed: "plain"), "blank line must remain")
    expect(
      ComposerDraft.verify(
        draftBefore: "keep this draft",
        incoming: multiline,
        observed: "keep this draft\n" + multiline
      ),
      "draft plus multiline"
    )
    expect(
      !ComposerDraft.verify(draftBefore: "keep this draft", incoming: multiline, observed: multiline),
      "overwriting a draft is not verified"
    )
    expect(
      !ComposerDraft.verify(draftBefore: "", incoming: multiline, observed: "line 1"),
      "partial insertion is not verified"
    )
    expect(
      !ComposerDraft.verify(draftBefore: "", incoming: "café 你好", observed: "cafe 你好"),
      "unicode must match exactly"
    )
    expect(
      ComposerDraft.verify(draftBefore: "", incoming: "  padded  \n\tline", observed: "  padded  \n\tline"),
      "whitespace and tabs are preserved"
    )
    expect(
      !ComposerDraft.draftPreserved(draftBefore: "keep this draft", observed: multiline),
      "overwrite is not draft preservation"
    )
    expect(
      ComposerDraft.draftPreserved(draftBefore: "keep this draft", observed: "keep this draft\n" + multiline),
      "prefix draft is preserved"
    )
    expect(
      ComposerDraft.verify(
        draftBefore: "",
        incoming: String(repeating: "long-", count: 400),
        observed: String(repeating: "long-", count: 400)
      ),
      "long message"
    )

    expect(
      ComposerDraft.conversationIdVisible(in: ["codex://threads/thread-1"], conversationId: "thread-1"),
      "codex link"
    )
    expect(
      ComposerDraft.conversationIdVisible(in: ["https://chatgpt.com/c/thread-web-1"], conversationId: "thread-web-1"),
      "chatgpt url"
    )
    expect(
      !ComposerDraft.conversationIdVisible(in: ["Development prompt for verified composer insertion"], conversationId: "thread-1"),
      "window title is not a conversation id"
    )
    expect(
      !ComposerDraft.conversationIdVisible(in: ["app://-/index.html"], conversationId: "thread-1"),
      "missing id is not verified"
    )

    print("composer-insertion-ok")
  }

  static func expect(_ condition: Bool, _ message: String) {
    if !condition {
      fputs("composer-insertion-failed: \(message)\n", stderr)
      exit(1)
    }
  }
}
