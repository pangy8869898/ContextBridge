import SwiftUI
import UniformTypeIdentifiers

struct WorkspaceRoot: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    if model.showManage {
      ManageRoot()
    } else {
      WorkspaceView()
    }
  }
}

struct WorkspaceView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var projectName = ""
  @State private var showSettings = false

  var body: some View {
    NavigationSplitView {
      sidebar
        .navigationSplitViewColumnWidth(min: 220, ideal: 248, max: 300)
    } detail: {
      VStack(spacing: 0) {
        workspaceToolbar
        Divider().opacity(0.35)
        panelRow
        if !model.notice.isEmpty {
          Text(model.notice)
            .font(.callout)
            .foregroundStyle(.secondary)
            .padding(.horizontal, 16)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.quaternary.opacity(0.25))
        }
      }
      .background(Color(nsColor: .windowBackgroundColor))
    }
    .sheet(isPresented: $showSettings) {
      SettingsSheet()
        .environmentObject(model)
        .frame(minWidth: 640, minHeight: 520)
    }
    .task {
      await model.refresh()
      var tick = 0
      while !Task.isCancelled {
        await model.captureAuthorizedWebTurns()
        tick += 1
        if tick % 5 == 0 { await model.recoverCoreIfNeeded() }
        try? await Task.sleep(nanoseconds: 2_000_000_000)
      }
    }
    .onChange(of: model.selectedProjectId) { _, id in
      guard let id else { return }
      Task { try? await model.loadProject(id) }
    }
  }

  private var sidebar: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text("ContextBridge")
        .font(.headline)
        .padding(.horizontal, 16)
        .padding(.top, 16)
        .padding(.bottom, 8)
      Text("One workspace. Shared memory.")
        .font(.caption)
        .foregroundStyle(.secondary)
        .padding(.horizontal, 16)
        .padding(.bottom, 12)

      List(selection: $model.selectedProjectId) {
        ForEach(model.visibleProjects) { project in
          Text(project.name).tag(project.id)
        }
      }
      .listStyle(.sidebar)

      VStack(alignment: .leading, spacing: 8) {
        TextField("New project", text: $projectName)
          .textFieldStyle(.roundedBorder)
        Button("Create project") {
          let name = projectName
          projectName = ""
          Task { await model.createProject(name: name) }
        }
        .disabled(projectName.trimmingCharacters(in: .whitespaces).isEmpty)
      }
      .padding(12)

      Divider().opacity(0.35)

      VStack(alignment: .leading, spacing: 8) {
        Text("Applications")
          .font(.caption)
          .foregroundStyle(.secondary)
        ForEach(workspaceApps) { app in
          Toggle(isOn: enabledBinding(app.id)) {
            HStack {
              Circle()
                .fill(model.isRunning(app) ? Color.green.opacity(0.8) : Color.secondary.opacity(0.35))
                .frame(width: 7, height: 7)
              Text(app.title)
            }
          }
          .toggleStyle(.checkbox)
        }
      }
      .padding(12)

      Spacer()

      memoryChip
        .padding(12)

      Button("Settings") { showSettings = true }
        .buttonStyle(.plain)
        .foregroundStyle(.secondary)
        .padding(.horizontal, 16)
        .padding(.bottom, 16)
    }
  }

  private var workspaceToolbar: some View {
    HStack(spacing: 12) {
      Text(model.selectedProject?.name ?? "Select a project")
        .font(.title3.weight(.semibold))
      Spacer()
      Picker("Panels", selection: modeBinding) {
        Text("One").tag(WorkspaceLayoutMode.single)
        Text("Two").tag(WorkspaceLayoutMode.dual)
        Text("Three").tag(WorkspaceLayoutMode.triple)
      }
      .pickerStyle(.segmented)
      .frame(width: 200)
      Button(model.workspace.focusMode ? "Exit focus" : "Focus") {
        model.toggleFocus()
      }
      .disabled(model.workspace.visibleApps.isEmpty)
      Button("Arrange native windows") {
        model.arrangeWindows()
      }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
  }

  private var panelRow: some View {
    let apps = model.workspace.visibleApps.compactMap { id in workspaceApps.first { $0.id == id } }
    return HSplitView {
      ForEach(apps) { app in
        ApplicationPanel(app: app)
          .frame(minWidth: 280)
          .onDrag { NSItemProvider(object: app.id as NSString) }
          .onDrop(of: [UTType.plainText], isTargeted: nil) { providers in
            drop(providers, before: app.id)
          }
      }
    }
    .padding(12)
  }

  private var memoryChip: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text("Shared memory")
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("\(model.messages.count) approved")
        .font(.callout.weight(.medium))
      if !model.memoryActivity.isEmpty {
        Text(model.memoryActivity)
          .font(.caption)
          .foregroundStyle(.secondary)
      }
      if !model.drafts.isEmpty {
        Text("\(model.drafts.count) draft\(model.drafts.count == 1 ? "" : "s") need review")
          .font(.caption)
          .foregroundStyle(.orange)
      } else {
        Text("Nothing waiting for review")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
    }
    .padding(10)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.quaternary.opacity(0.35), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private var modeBinding: Binding<WorkspaceLayoutMode> {
    Binding(
      get: { model.workspace.mode },
      set: { model.setLayoutMode($0) }
    )
  }

  private func enabledBinding(_ id: String) -> Binding<Bool> {
    Binding(
      get: { model.workspace.enabled.contains(id) },
      set: { model.setAppEnabled(id, $0) }
    )
  }

  private func drop(_ providers: [NSItemProvider], before target: String) -> Bool {
    guard let provider = providers.first else { return false }
    provider.loadItem(forTypeIdentifier: UTType.plainText.identifier, options: nil) { item, _ in
      let value: String?
      if let data = item as? Data {
        value = String(data: data, encoding: .utf8)
      } else {
        value = item as? String
      }
      guard let id = value?.trimmingCharacters(in: .whitespacesAndNewlines), !id.isEmpty else { return }
      DispatchQueue.main.async {
        model.movePanel(id, before: target)
      }
    }
    return true
  }
}

struct ApplicationPanel: View {
  @EnvironmentObject private var model: ContextModel
  let app: DesktopChatApp

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        VStack(alignment: .leading, spacing: 2) {
          Text(app.title).font(.headline)
          Text(panelKind)
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        Spacer()
        Button("Focus") { model.focusPanel(app.id) }
          .buttonStyle(.plain)
          .foregroundStyle(.secondary)
      }

      statusBlock

      if app.id == "chatgpt" || app.id == "grok" {
        OfficialWebPanel(clientId: app.id) { href in
          model.noteWebURL(clientId: app.id, href: href)
        }
        .frame(maxWidth: .infinity, minHeight: 280, maxHeight: .infinity)
        .layoutPriority(1)
        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
      } else {
        nativeBody
      }

      if !model.drafts.isEmpty {
        ForEach(model.drafts.prefix(2)) { draft in
          HStack(alignment: .top) {
            Text(draft.text).lineLimit(2).font(.caption)
            Spacer()
            Button("Approve") { Task { await model.approveDraft(draft.id) } }
          }
        }
      }

      actionRow
    }
    .padding(12)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .background(.background, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: 14, style: .continuous)
        .strokeBorder(.quaternary, lineWidth: 1)
    )
  }

  private var panelKind: String {
    if app.id == "chatgpt" || app.id == "grok" {
      return "Official web panel"
    }
    return model.isRunning(app) ? "Native application running" : "Native application not running"
  }

  private var nativeBody: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(app.id == "cursor"
        ? "This panel coordinates Cursor. Work stays in the Cursor window. Cursor is not embedded."
        : "This panel coordinates Claude Desktop. Work stays in the Claude window. Claude Desktop is not embedded.")
        .font(.callout)
        .foregroundStyle(.secondary)
      Spacer()
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private var statusBlock: some View {
    VStack(alignment: .leading, spacing: 3) {
      Text(authorizationLine)
      Text(retrievalLine)
      Text(conversationLine).foregroundStyle(.secondary)
    }
    .font(.caption)
  }

  private var actionRow: some View {
    HStack(spacing: 6) {
      Button("Continue") { Task { await model.continueIn(app.id) } }
        .disabled(model.selectedProjectId == nil)
      if app.id == "cursor" || app.id == "claude-desktop" {
        Button("Open") { model.openChat(app) }
      }
      Button("Copy") { Task { await model.copyFor(app.id) } }
        .disabled(!model.canCopy(for: app.id))
      if app.id == "chatgpt" || app.id == "grok" {
        Button("Link") { Task { await model.linkObservedConversation(app.id) } }
        Button("Capture") { Task { await model.enableCapture(for: app.id) } }
      }
    }
    .controlSize(.small)
  }

  private var authorizationLine: String {
    if model.activeSession(for: app.id) != nil {
      return "Authorized to read the selected memory."
    }
    return "Not authorized yet. Continue asks only for this application."
  }

  private var retrievalLine: String {
    if model.activeSession(for: app.id)?.retrievalRecorded == true {
      return "Retrieval recorded. That does not mean a message was submitted."
    }
    return "Retrieval not recorded. Available memory is not retrieval."
  }

  private var conversationLine: String {
    if app.id == "cursor" { return "Conversation: Cursor has no conversation link." }
    if model.observedConversationIds[app.id] != nil {
      return "Open conversation id observed from the page URL."
        + (model.conversationMatchesOpenPage(app.id) ? " Linked." : " Not linked yet.")
    }
    if let binding = model.linkedBinding(app.id) {
      if binding.staleAt != nil { return "Conversation link is stale." }
      return "Conversation linked."
    }
    return "No conversation link stored."
  }
}

struct SettingsSheet: View {
  @EnvironmentObject private var model: ContextModel
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      HStack {
        Text("Settings").font(.title2)
        Spacer()
        Button("Done") { dismiss() }
      }
      .padding(16)
      Form {
        Section("Workspace") {
          Button("Manage memory, sessions, and links") {
            model.showManage = true
            dismiss()
          }
          Text("The previous management screens stay available here.")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        Section("Access") {
          ForEach(model.sessions.filter { $0.status == "active" }) { session in
            HStack {
              Text("\(appTitleFor(session.targetClientId ?? "")) is authorized")
              Spacer()
              Button("Revoke") {
                model.selectedSessionId = session.id
                Task { await model.revokeSession() }
              }
            }
          }
          if model.sessions.filter({ $0.status == "active" }).isEmpty {
            Text("No application is authorized for this project.")
              .foregroundStyle(.secondary)
          }
        }
        Section("Core") {
          LabeledContent("Status") { Text(model.coreUp ? "Listening" : "Unavailable") }
          Button("Recheck") { Task { await model.refresh() } }
        }
        Section("Accessibility") {
          LabeledContent("Status") { Text(model.accessibility) }
          Text("Needed only to arrange native application windows.")
            .font(.caption)
            .foregroundStyle(.secondary)
          Button("Open Accessibility settings") { model.openAccessibilitySettings() }
        }
      }
      .formStyle(.grouped)
    }
  }
}

struct ManageRoot: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(spacing: 0) {
      HStack {
        Button("Back to workspace") { model.showManage = false }
        Spacer()
        Text("Management")
          .foregroundStyle(.secondary)
      }
      .padding(12)
      ManageView()
    }
  }
}

let workspaceApps: [DesktopChatApp] = desktopChatApps
