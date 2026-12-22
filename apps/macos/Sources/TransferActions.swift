import AppKit
import ApplicationServices
import Foundation

struct HandoffRow: Decodable, Identifiable {
  let id: String
  let taskId: String?
  let projectId: String
  let sourceClient: String
  let destinationClient: String
  let conversationId: String?
  let bindingId: String?
  let text: String
  let status: String
  let deliveryMechanism: String?
  let resultText: String?
  let resultStatus: String?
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
    await sendHandoff(destination: "cursor", explicit: explicit, latest: false)
  }

  func sendToChatGPT(explicit: String? = nil) async {
    await sendHandoff(destination: "chatgpt", explicit: explicit, latest: false)
  }

  func sendLatestResponse() async {
    let source = NativeBridge.sourceClient(for: NativeBridge.frontmostBundleId())
    if source == "chatgpt" {
      await sendHandoff(destination: "cursor", explicit: nil, latest: true)
    } else if source == "cursor" {
      await sendHandoff(destination: "chatgpt", explicit: nil, latest: true)
    } else {
      notice = "Bring ChatGPT or Cursor forward, then send the latest response. Selected-text transfer is still available."
    }
  }

  func returnTaskResult() async {
    guard let projectId = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    await perform {
      let handoffs = try await self.api.handoffs(projectId: projectId)
      guard let task = handoffs.first(where: { $0.resultStatus == "approved" && ($0.resultText?.isEmpty == false) }) else {
        self.notice = "No approved task result is ready to return. Approve the Cursor result first."
        return
      }
      let text = task.resultText ?? ""
      let delivery = await self.deliver(
        text: text,
        destination: "chatgpt",
        conversationId: task.conversationId ?? self.linkedBinding("chatgpt")?.externalRef,
        requireConversation: true
      )
      _ = try await self.api.recordHandoffDelivery(
        handoffId: task.id,
        status: delivery.status,
        mechanism: delivery.mechanism
      )
      self.notice = delivery.notice
    }
  }

  func approveLatestTaskResult() async {
    guard let projectId = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    await perform {
      let handoffs = try await self.api.handoffs(projectId: projectId)
      guard let task = handoffs.first(where: { $0.resultStatus == "draft" }) else {
        self.notice = "No draft task result is waiting for approval."
        return
      }
      _ = try await self.api.approveHandoffResult(handoffId: task.id)
      self.notice = "Approved the task result. Return Task Result can deliver it to ChatGPT."
    }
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

  private func sendHandoff(destination: String, explicit: String?, latest: Bool) async {
    guard let projectId = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    let source = destination == "cursor" ? "chatgpt" : "cursor"
    let captured: (text: String, origin: String)?
    if latest {
      let bundles = source == "chatgpt" ? NativeBridge.chatgptBundles : NativeBridge.cursorBundles
      if let latestText = NativeBridge.latestCompletedResponse(from: bundles) {
        captured = (latestText, "latest")
      } else if let fallback = captureTransferText(explicit: explicit) {
        captured = fallback
        notice = "The latest completed response could not be identified reliably. Using the current selection or clipboard."
      } else {
        notice = "The latest completed response could not be identified. Select the response, or copy it, and try again."
        return
      }
    } else {
      captured = captureTransferText(explicit: explicit)
    }
    guard let captured else {
      notice = "Select the response or report first. If Accessibility cannot read the selection, copy it and run the action again."
      return
    }
    await perform {
      let sourceBinding = source == "chatgpt" ? self.linkedBinding("chatgpt") : self.linkedBinding("cursor")
      let destinationBinding = destination == "chatgpt" ? self.linkedBinding("chatgpt") : self.linkedBinding("cursor")
      let conversationId = destination == "chatgpt" ? destinationBinding?.externalRef : sourceBinding?.externalRef
      let bindingId = destination == "chatgpt" ? destinationBinding?.id : sourceBinding?.id
      let handoff = try await self.api.createHandoff(
        projectId: projectId,
        sourceClient: source,
        destinationClient: destination,
        text: captured.text,
        conversationId: conversationId,
        bindingId: bindingId
      )
      let delivery = await self.deliver(
        text: handoff.text,
        destination: destination,
        conversationId: destination == "chatgpt" ? conversationId : nil,
        requireConversation: destination == "chatgpt" && conversationId != nil
      )
      _ = try await self.api.recordHandoffDelivery(
        handoffId: handoff.id,
        status: delivery.status,
        mechanism: delivery.mechanism
      )
      self.notice = delivery.notice
    }
  }

  private func deliver(
    text: String,
    destination: String,
    conversationId: String?,
    requireConversation: Bool
  ) async -> (status: String, mechanism: String, notice: String) {
    if destination == "cursor" {
      NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
      switch NativeBridge.insert(into: NativeBridge.cursorBundles, text: text) {
      case .inserted:
        return (
          "inserted",
          "accessibility",
          "Inserted into the Cursor Agent composer and independently verified the composer contents. The existing draft was preserved. Send was not pressed. Inserted is not submitted."
        )
      case .refused(let reason):
        copyToClipboard(text)
        if let url = NativeBridge.cursorPromptURL(for: text) {
          NativeBridge.open(url)
          try? await Task.sleep(nanoseconds: 600_000_000)
          if NativeBridge.cursorPromptDialogContains(text) {
            return (
              "copied",
              "deeplink",
              "\(reason) The prompt is on the clipboard for recovery. Cursor opened a confirmation dialog with the exact prompt. Create Chat was not pressed. Copied is not inserted, and Send was not pressed."
            )
          }
        }
        NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
        return (
          "copied",
          "clipboard",
          "\(reason) The prompt is on the clipboard and Cursor is open. Paste it yourself. Copied is not inserted, and Send was not pressed."
        )
      }
    }

    if let conversationId, !conversationId.isEmpty {
      NativeBridge.open(URL(string: "codex://threads/\(conversationId)")!)
      try? await Task.sleep(nanoseconds: 500_000_000)
    } else {
      NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    }
    switch NativeBridge.insert(
      into: NativeBridge.chatgptBundles,
      text: text,
      conversationId: conversationId,
      requireConversation: requireConversation
    ) {
    case .inserted:
      return (
        "inserted",
        "accessibility",
        "Inserted into the ChatGPT composer and independently verified the composer contents. The existing draft was preserved. Send was not pressed. Inserted is not submitted."
      )
    case .refused(let reason):
      copyToClipboard(text)
      NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
      return (
        "copied",
        "clipboard",
        "\(reason) The report is on the clipboard and ChatGPT is open. Paste it yourself. Copied is not inserted, and Send was not pressed."
      )
    }
  }

  private func copyToClipboard(_ text: String) {
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(text, forType: .string)
  }

  private func AXTrusted() -> Bool {
    AXIsProcessTrusted()
  }
}
