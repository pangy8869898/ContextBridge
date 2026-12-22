import AppKit
import Foundation
import WebKit

extension ContextModel {
  func persistWorkspace() {
    WorkspaceStore.save(workspace)
  }

  func setAppEnabled(_ id: String, _ on: Bool) {
    workspace.setEnabled(id, on)
    persistWorkspace()
  }

  func setLayoutMode(_ mode: WorkspaceLayoutMode) {
    workspace.mode = mode
    workspace.focusMode = false
    workspace.normalize()
    persistWorkspace()
  }

  func movePanel(_ id: String, before target: String) {
    workspace.move(id, before: target)
    persistWorkspace()
  }

  func focusPanel(_ id: String) {
    workspace.focused = id
    workspace.focusMode = true
    persistWorkspace()
  }

  func toggleFocus() {
    if workspace.focusMode {
      workspace.focusMode = false
    } else {
      workspace.focused = workspace.visibleApps.first
      workspace.focusMode = workspace.focused != nil
    }
    persistWorkspace()
  }

  func isRunning(_ app: DesktopChatApp) -> Bool {
    if app.id == "chatgpt" || app.id == "grok" { return true }
    let running = runningBundles()
    return app.bundleIds.contains { running.contains($0) }
  }

  func activeSession(for clientId: String) -> SessionRow? {
    sessions.first { $0.status == "active" && $0.targetClientId == clientId }
  }

  func canCopy(for clientId: String) -> Bool {
    activeSession(for: clientId) != nil && !messages.isEmpty
  }

  func arrangeWindows() {
    let native = workspace.visibleApps.compactMap { id -> ArrangedApp? in
      guard let app = desktopChatApps.first(where: { $0.id == id }), !app.bundleIds.isEmpty else { return nil }
      return ArrangedApp(id: app.id, bundleIds: app.bundleIds)
    }
    notice = WindowArranger.arrange(apps: native, workspaceFrame: .zero)
  }

  func continueIn(_ clientId: String) async {
    targetClient = clientId
    selectActiveSessionForTarget()
    await reviewAndActivate()
    guard let session = activeSession(for: clientId) else { return }
    if clientId == "chatgpt" || clientId == "grok" {
      await deliverToWebPanel(clientId: clientId, sessionId: session.id)
      return
    }
    if let app = desktopChatApps.first(where: { $0.id == clientId }) {
      openChat(app)
    }
    let copied = await copyPreview()
    if let id = selectedProjectId { try? await loadProject(id) }
    let title = appTitleFor(clientId)
    if copied {
      notice = "Copied for \(title). It was not inserted, and Send was not pressed. Retrieval is recorded only if \(title) calls a ContextBridge tool."
    }
  }

  func copyFor(_ clientId: String) async {
    targetClient = clientId
    selectActiveSessionForTarget()
    _ = await copyPreview()
  }

  func linkedConversationId(_ clientId: String) -> String? {
    guard let ref = linkedBinding(clientId)?.externalRef, !ref.isEmpty else { return nil }
    return ConversationIdentityParser.parse(clientId: clientId, raw: ref)?.conversationId ?? ref
  }

  func conversationMatchesOpenPage(_ clientId: String) -> Bool {
    guard let linked = linkedConversationId(clientId),
          let observed = observedConversationIds[clientId],
          linkedBinding(clientId)?.staleAt == nil else { return false }
    return linked == observed
  }

  func recoverCoreIfNeeded() async {
    let healthy = (try? await api.health()) == true
    if healthy {
      if !coreUp {
        await refresh()
        notice = "Core is listening again."
      }
      return
    }
    await refresh()
    if !coreUp {
      notice = "Core is unavailable. ContextBridge will keep trying."
    }
  }

  func restoreLinkedWebConversations() {
    for clientId in ["chatgpt", "grok"] {
      guard let id = linkedConversationId(clientId) else { continue }
      let raw = clientId == "chatgpt"
        ? "https://chatgpt.com/c/\(id)"
        : "https://grok.com/chat/\(id)"
      guard let url = URL(string: raw), WebPanelStore.allowsNavigation(clientId: clientId, url: url) else { continue }
      let view = WebPanelRegistry.shared.webView(for: clientId)
      if view.url?.absoluteString.contains("/\(id)") == true { continue }
      view.load(URLRequest(url: url))
    }
  }

  func noteWebURL(clientId: String, href: String) {
    if observedWebURLs[clientId] == href { return }
    observedWebURLs[clientId] = href
    if let identity = ConversationIdentityParser.parse(clientId: clientId, raw: href) {
      observedConversationIds[clientId] = identity.conversationId
    } else {
      observedConversationIds[clientId] = nil
    }
  }

  func linkObservedConversation(_ clientId: String) async {
    guard let project = selectedProject else {
      notice = "Select a project first."
      return
    }
    guard let href = observedWebURLs[clientId],
          ConversationIdentityParser.parse(clientId: clientId, raw: href) != nil else {
      notice = "Open one conversation in the official page first. A window title is not used."
      return
    }
    if linkedBinding(clientId) != nil {
      notice = "A \(appTitleFor(clientId)) conversation is already linked."
      return
    }
    await perform {
      let created = try await self.api.createBinding(
        projectId: project.id,
        clientId: clientId,
        label: project.name,
        externalRef: href
      )
      _ = try await self.api.confirmBinding(created.id)
      try await self.loadProject(project.id)
      self.notice = "Linked the open \(appTitleFor(clientId)) conversation. Capture stays off until you allow it."
    }
  }

  func enableCapture(for clientId: String) async {
    guard let session = activeSession(for: clientId) else {
      notice = "Authorize \(appTitleFor(clientId)) before capture."
      return
    }
    guard let binding = linkedBinding(clientId), binding.verificationStatus == "user_confirmed", binding.staleAt == nil else {
      notice = "Link the open conversation before capture."
      return
    }
    await perform {
      _ = try await self.api.attachBinding(sessionId: session.id, bindingId: binding.id)
      _ = try await self.api.setCapture(sessionId: session.id, enabled: true)
      if let id = self.selectedProjectId { try await self.loadProject(id) }
      self.notice = "Capture is on for this authorized conversation. Unfinished replies are ignored. Drafts still need approval."
    }
  }

  func captureAuthorizedWebTurns() async {
    for clientId in ["chatgpt", "grok"] {
      await captureAuthorizedWebTurns(clientId: clientId)
    }
  }

  private func deliverToWebPanel(clientId: String, sessionId: String) async {
    targetClient = clientId
    await loadPreview(for: sessionId)
    let inserted = await insertPreviewIntoWebPanel(clientId: clientId)
    if inserted {
      notice = "Inserted approved memory into the \(appTitleFor(clientId)) composer. Send was not pressed. Insertion is not retrieval."
      return
    }
    let copied = await copyPreview()
    if copied {
      notice = "Copied for \(appTitleFor(clientId)). The composer was not updated. Copied is not inserted, submitted, or retrieved."
    }
  }

  private func insertPreviewIntoWebPanel(clientId: String) async -> Bool {
    guard !preview.isEmpty else { return false }
    guard conversationMatchesOpenPage(clientId) else { return false }
    let view = WebPanelRegistry.shared.webView(for: clientId)
    do {
      let result = try await view.evaluateJavaScript(WebPageAdapter.insertScript(text: preview))
      return (result as? String) == "inserted"
    } catch {
      return false
    }
  }

  private func captureAuthorizedWebTurns(clientId: String) async {
    guard let session = activeSession(for: clientId), session.captureEnabled else { return }
    guard let binding = linkedBinding(clientId), binding.staleAt == nil else { return }
    guard conversationMatchesOpenPage(clientId) else { return }
    let view = WebPanelRegistry.shared.webView(for: clientId)
    do {
      let raw = try await view.evaluateJavaScript(WebPageAdapter.snapshotScript(for: clientId))
      guard let text = raw as? String, let data = text.data(using: .utf8) else { return }
      let snapshot = try JSONDecoder().decode(WebPageSnapshot.self, from: data)
      if snapshot.streaming { return }
      var storedNew = false
      for message in snapshot.messages where message.role == "user" || message.role == "assistant" {
        let key = "\(binding.id)|\(message.role)|\(message.text)"
        if capturedTurnKeys.contains(key) { continue }
        let saved = try await api.captureMessage(
          sessionId: session.id,
          bindingId: binding.id,
          role: message.role,
          text: message.text,
          complete: true
        )
        capturedTurnKeys.insert(key)
        if !knownDraftIds.contains(saved.id) && !knownApprovedIds.contains(saved.id) {
          storedNew = true
          knownDraftIds.insert(saved.id)
        }
      }
      if storedNew, let id = selectedProjectId {
        try await loadProject(id)
        memoryActivity = "New draft from \(appTitleFor(clientId)). Approve it before it is shared."
      }
    } catch {
      return
    }
  }
}
