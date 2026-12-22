import AppKit
import ApplicationServices
import Foundation

struct HandoffRow: Decodable, Identifiable {
  let id: String
  let projectId: String
  let sourceClient: String
  let destinationClient: String
  let text: String
  let status: String
  let deliveryMechanism: String?
}

extension ContextModel {
  func captureTransferText(explicit: String? = nil) -> (text: String, origin: String)? {
    if let explicit, !explicit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      return (explicit, "selection")
    }
    if AXTrusted(), let selected = NativeBridge.selectedText() {
      return (selected, "selection")
    }
    if let clipboard = NativeBridge.clipboardText() {
      return (clipboard, "clipboard")
    }
    return nil
  }

  func sendToCursor(explicit: String? = nil) async {
    await sendHandoff(destination: "cursor", explicit: explicit)
  }

  func sendToChatGPT(explicit: String? = nil) async {
    await sendHandoff(destination: "chatgpt", explicit: explicit)
  }

  func saveSelectionToMemory(explicit: String? = nil) async {
    guard let projectId = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    guard let captured = captureTransferText(explicit: explicit) else {
      notice = "Select text in ChatGPT or Cursor, or copy it first. The clipboard is read only when you ask."
      return
    }
    let source = NativeBridge.sourceClient(for: NativeBridge.frontmostBundleId()) ?? "chatgpt"
    await perform {
      _ = try await self.api.capture(
        projectId: projectId,
        clientId: source,
        role: "unknown",
        text: captured.text,
        conversationId: "",
        captureMethod: captured.origin == "clipboard" ? "clipboard" : "manual",
        confirm: false
      )
      try await self.loadProject(projectId)
      self.notice = "Saved a draft to project memory. Approve it before it is shared."
    }
  }

  private func sendHandoff(destination: String, explicit: String?) async {
    guard let projectId = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    guard let captured = captureTransferText(explicit: explicit) else {
      notice = "Select the response or report first. If Accessibility cannot read the selection, copy it and run the action again."
      return
    }
    let source = destination == "cursor" ? "chatgpt" : "cursor"
    await perform {
      let conversationId = destination == "chatgpt" ? linkedBinding("chatgpt")?.externalRef : nil
      let handoff = try await self.api.createHandoff(
        projectId: projectId,
        sourceClient: source,
        destinationClient: destination,
        text: captured.text,
        conversationId: conversationId
      )
      let delivery = await self.deliver(handoff: handoff, destination: destination)
      _ = try await self.api.recordHandoffDelivery(
        handoffId: handoff.id,
        status: delivery.status,
        mechanism: delivery.mechanism
      )
      self.notice = delivery.notice
    }
  }

  private func deliver(handoff: HandoffRow, destination: String) async -> (status: String, mechanism: String, notice: String) {
    if destination == "cursor" {
      NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
      if NativeBridge.insert(into: NativeBridge.cursorBundles, text: handoff.text) {
        return (
          "inserted",
          "accessibility",
          "Inserted into the Cursor composer. Send was not pressed. Inserted is not submitted."
        )
      }
      if let url = NativeBridge.cursorPromptURL(for: handoff.text) {
        NativeBridge.open(url)
        try? await Task.sleep(nanoseconds: 600_000_000)
        if NativeBridge.composerContains(bundleIds: NativeBridge.cursorBundles, text: handoff.text) {
          return (
            "inserted",
            "deeplink",
            "Cursor opened the prompt deeplink and the composer contains the text. Send was not pressed."
          )
        }
        if NativeBridge.cursorPromptDialogContains(handoff.text) {
          return (
            "copied",
            "deeplink",
            "Cursor opened a confirmation dialog with the exact prompt. Create Chat was not pressed. Copied is not inserted, and Send was not pressed."
          )
        }
        return (
          "copied",
          "deeplink",
          "Asked Cursor to prefill the prompt. Insertion was not verified. Copied is not inserted, and Send was not pressed."
        )
      }
      copyToClipboard(handoff.text)
      NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
      return (
        "copied",
        "clipboard",
        "The prompt is on the clipboard and Cursor is open. Paste it yourself. Copied is not inserted, and Send was not pressed."
      )
    }

    if let binding = linkedBinding("chatgpt"), binding.staleAt == nil, let thread = binding.externalRef, !thread.isEmpty {
      NativeBridge.open(URL(string: "codex://threads/\(thread)")!)
      try? await Task.sleep(nanoseconds: 400_000_000)
    } else {
      NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    }
    if NativeBridge.insert(into: NativeBridge.chatgptBundles, text: handoff.text) {
      return (
        "inserted",
        "accessibility",
        "Inserted into the ChatGPT composer. Send was not pressed. Inserted is not submitted."
      )
    }
    copyToClipboard(handoff.text)
    NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    return (
      "copied",
      "clipboard",
      "The report is on the clipboard and ChatGPT is open. Paste it yourself. Copied is not inserted, and Send was not pressed."
    )
  }

  private func copyToClipboard(_ text: String) {
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(text, forType: .string)
  }

  private func AXTrusted() -> Bool {
    AXIsProcessTrusted()
  }
}
