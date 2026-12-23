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
  let lifecycle: String?
  let conversationCheck: String?
  let contentSha256: String?
  let createdAt: String?
  let updatedAt: String?
  let failureDetail: String?
  let resultDeliveryStatus: String?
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
    guard requireAccessibility() else { return }
    guard let projectId = selectedProjectId else {
      report("Select a project first.")
      return
    }
    let captured: (text: String, origin: String)?
    if let explicit, !explicit.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      captured = (explicit, "selection")
    } else if let latestText = await captureLatest(from: .chatgpt) {
      captured = (latestText, "latest")
    } else {
      let detail = LatestResponse.lastFailure.isEmpty ? "" : " \(LatestResponse.lastFailure)"
      report("The latest completed ChatGPT response could not be identified.\(detail) Wait until the reply finishes, then try Send to Cursor again.")
      return
    }
    guard let captured else { return }
    await perform {
      let observedId = await Task.detached(priority: .userInitiated) {
        LatestResponse.observedConversationId(destination: .chatgpt)
      }.value
      let sourceBinding = self.linkedBinding("chatgpt")
      let conversationId = observedId
      let handoff = try await self.api.createHandoff(
        projectId: projectId,
        sourceClient: "chatgpt",
        destinationClient: "cursor",
        text: captured.text,
        conversationId: conversationId,
        bindingId: sourceBinding?.id
      )
      if let conversationId, !conversationId.isEmpty {
        _ = try await self.api.recordConversationCheck(
          handoffId: handoff.id,
          conversationId: conversationId,
          conversationCheck: "thread_id"
        )
      } else {
        _ = try await self.api.recordConversationCheck(
          handoffId: handoff.id,
          conversationCheck: "content_fallback"
        )
      }
      let delivery = await self.deliver(
        text: handoff.text,
        destination: "cursor",
        conversationId: nil,
        requireConversation: false
      )
      _ = try await self.api.recordHandoffDelivery(
        handoffId: handoff.id,
        status: delivery.status,
        mechanism: delivery.mechanism
      )
      if delivery.status != "inserted" {
        _ = try await self.api.failHandoff(handoffId: handoff.id, detail: delivery.notice)
      }
      self.report(delivery.notice)
    }
  }

  func sendToChatGPT(explicit: String? = nil) async {
    await sendSelected(destination: "chatgpt", explicit: explicit)
  }

  func sendLatestResponse() async {
    await sendToCursor()
  }

  func returnToChatGPT() async {
    guard requireAccessibility() else { return }
    guard let projectId = selectedProjectId else {
      report("Select a project first.")
      return
    }
    await perform {
      let handoffs = try await self.api.handoffs(projectId: projectId)
      let pending = handoffs.filter {
        $0.sourceClient == "chatgpt" && $0.destinationClient == "cursor" &&
          ($0.lifecycle == "awaiting_execution" || $0.lifecycle == "result_captured")
      }
      let awaiting = pending.filter { $0.lifecycle == "awaiting_execution" }
      if awaiting.count > 1 {
        self.report("More than one Cursor task is waiting for a result. Finish or cancel a task in Activity before returning a report.")
        return
      }
      guard let task = awaiting.first ?? pending.first(where: { $0.lifecycle == "result_captured" }) else {
        self.report("Send a ChatGPT response to Cursor first. Return to ChatGPT uses that originating conversation.")
        return
      }
      guard let cursorReport = await self.captureLatest(from: .cursor) else {
        let detail = LatestResponse.lastFailure.isEmpty ? "" : " \(LatestResponse.lastFailure)"
        self.report("The latest completed Cursor report could not be identified.\(detail) Wait until the Agent finishes, then try Return to ChatGPT again.")
        return
      }
      _ = try await self.api.saveHandoffResult(handoffId: task.id, text: cursorReport)
      let observedId = await Task.detached(priority: .userInitiated) {
        LatestResponse.observedConversationId(destination: .chatgpt)
      }.value
      let conversationId = task.conversationId ?? self.linkedBinding("chatgpt")?.externalRef
      if let conversationId, !conversationId.isEmpty {
        if observedId != conversationId {
          self.copyToClipboard(cursorReport)
          NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
          _ = try await self.api.failHandoff(
            handoffId: task.id,
            detail: "The originating ChatGPT conversation identifier could not be verified."
          )
          self.report("The originating ChatGPT conversation could not be verified. The Cursor report is on the clipboard. Open the original conversation and paste it yourself. Send was not pressed.")
          return
        }
        let delivery = await self.deliver(
          text: cursorReport,
          destination: "chatgpt",
          conversationId: conversationId,
          requireConversation: true
        )
        _ = try await self.api.recordResultReturned(
          handoffId: task.id,
          status: delivery.status,
          mechanism: delivery.mechanism
        )
        if delivery.status != "inserted" {
          _ = try await self.api.failHandoff(handoffId: task.id, detail: delivery.notice)
        }
        self.report(delivery.notice)
        return
      }
      let visible = await Task.detached(priority: .userInitiated) {
        LatestResponse.conversationContains(task.text, destination: .chatgpt)
      }.value
      guard visible else {
        self.copyToClipboard(cursorReport)
        NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
        _ = try await self.api.failHandoff(
          handoffId: task.id,
          detail: "The originating ChatGPT conversation could not be verified."
        )
        self.report("The originating ChatGPT conversation could not be verified. The Cursor report is on the clipboard. Open the original conversation and paste it yourself. Send was not pressed.")
        return
      }
      _ = try await self.api.recordConversationCheck(handoffId: task.id, conversationCheck: "content_fallback")
      let delivery = await self.deliver(
        text: cursorReport,
        destination: "chatgpt",
        conversationId: nil,
        requireConversation: false
      )
      _ = try await self.api.recordResultReturned(
        handoffId: task.id,
        status: delivery.status,
        mechanism: delivery.mechanism
      )
      if delivery.status != "inserted" {
        _ = try await self.api.failHandoff(handoffId: task.id, detail: delivery.notice)
      }
      self.report(delivery.notice + " Conversation identity used a content fallback, not a thread id. Project memory was not approved.")
    }
  }

  func returnTaskResult() async {
    await returnToChatGPT()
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
      self.notice = "Approved the task result for project memory. Return to ChatGPT does not require this approval."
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

  private func sendSelected(destination: String, explicit: String?) async {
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

  private func captureLatest(from destination: ComposerDestination) async -> String? {
    await Task.detached(priority: .userInitiated) {
      LatestResponse.capture(from: destination)
    }.value
  }

  private func deliver(
    text: String,
    destination: String,
    conversationId: String?,
    requireConversation: Bool
  ) async -> (status: String, mechanism: String, notice: String) {
    if destination == "cursor" {
      if cursorFolderPath() != nil {
        _ = NativeOrchestration.openCursorWorkspace(cursorFolderPath()!)
        try? await Task.sleep(nanoseconds: 400_000_000)
      }
      let result = await Task.detached(priority: .userInitiated) {
        NativeBridge.insert(into: NativeBridge.cursorBundles, text: text)
      }.value
      switch result {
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
    } else if let name = chatgptProjectName() {
      _ = NativeOrchestration.openChatGPTProject(named: name)
      try? await Task.sleep(nanoseconds: 400_000_000)
    }
    let result = await Task.detached(priority: .userInitiated) {
      NativeBridge.insert(
        into: NativeBridge.chatgptBundles,
        text: text,
        conversationId: conversationId,
        requireConversation: requireConversation
      )
    }.value
    switch result {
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

  private func requireAccessibility() -> Bool {
    accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
    if accessibility == "trusted" { return true }
    report("Accessibility is not trusted for this ContextBridge copy. Open System Settings → Privacy & Security → Accessibility, remove any old ContextBridge entry, add this copy from ~/Applications, turn it on, then press Recheck in Settings.")
    return false
  }

  func report(_ message: String) {
    notice = message
    TransferFeedback.post(message)
    if message.localizedCaseInsensitiveContains("could not be verified") {
      recovery = RecoveryItem(message: message)
      openMainWindow(area: "project")
    }
  }
}
