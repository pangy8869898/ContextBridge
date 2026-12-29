import AppKit
import SwiftUI

struct ProductRoot: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    NavigationSplitView {
      ProductSidebar()
        .navigationSplitViewColumnWidth(min: 200, ideal: 228, max: 280)
    } detail: {
      Group {
        if model.productArea == "activity" {
          ActivityView()
        } else if model.productArea == "accounts" {
          AccountsView()
        } else {
          ProjectDetailView()
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(Color(nsColor: .windowBackgroundColor))
    }
    .sheet(isPresented: $model.showCreateProject) {
      NewProjectSheet(
        name: $model.projectDraftName,
        folder: $model.cursorFolderDraft,
        chooseFolder: { model.chooseCursorFolder() }
      ) {
        let name = model.projectDraftName
        let folder = model.cursorFolderDraft
        model.projectDraftName = ""
        model.cursorFolderDraft = ""
        model.showCreateProject = false
        Task { await model.createProject(name: name, cursorFolder: folder) }
      } cancel: {
        model.projectDraftName = ""
        model.cursorFolderDraft = ""
        model.showCreateProject = false
      }
    }
    .sheet(isPresented: $model.showConnectApplications) {
      ConnectApplicationsSheet()
        .environmentObject(model)
    }
    .sheet(isPresented: $model.showRenameProject) {
      ProjectNameSheet(
        title: "Rename Project",
        actionTitle: "Rename",
        name: $model.projectDraftName
      ) {
        let name = model.projectDraftName
        model.projectDraftName = ""
        model.showRenameProject = false
        Task { await model.renameSelected(name: name) }
      } cancel: {
        model.projectDraftName = ""
        model.showRenameProject = false
      }
    }
    .sheet(isPresented: $model.showOnboarding) {
      OnboardingView()
        .environmentObject(model)
    }
    .sheet(item: $model.recovery) { item in
      RecoverySheet(message: item.message) {
        NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
      } dismiss: {
        model.recovery = nil
      }
    }
    .sheet(isPresented: $model.showAdvancedManage) {
      VStack(spacing: 0) {
        HStack {
          Text("Management")
            .foregroundStyle(.secondary)
          Spacer()
          Button("Done") { model.showAdvancedManage = false }
        }
        .padding(12)
        ManageView()
      }
      .frame(minWidth: 860, minHeight: 560)
    }
    .sheet(isPresented: $model.showWorkspaceExperiment) {
      VStack(spacing: 0) {
        HStack {
          Text("Paused workspace experiments")
            .foregroundStyle(.secondary)
          Spacer()
          Button("Done") { model.showWorkspaceExperiment = false }
        }
        .padding(12)
        WorkspaceRoot()
      }
      .frame(minWidth: 980, minHeight: 640)
    }
    .task {
      await model.refresh()
      await model.loadRecentTasks()
    }
    .onChange(of: model.selectedProjectId) { _, id in
      guard let id else { return }
      let shouldRestore = model.allowNativeRestore
      model.productArea = "project"
      Task {
        try? await model.loadProject(id)
        await model.loadRecentTasks()
        if shouldRestore {
          model.restoreNativeEnvironments()
        }
      }
    }
  }
}

struct ProductSidebar: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      List(selection: $model.selectedProjectId) {
        Section("Projects") {
          ForEach(activeProjects) { project in
            projectRow(project, secondary: false)
          }
        }
        if !developmentProjects.isEmpty {
          Section("Development") {
            ForEach(developmentProjects) { project in
              projectRow(project, secondary: true)
            }
          }
        }
        if model.showArchivedProjects {
          Section("Archived") {
            ForEach(archivedProjects) { project in
              projectRow(project, secondary: true)
            }
          }
        }
      }
      .listStyle(.sidebar)

      VStack(alignment: .leading, spacing: 8) {
        Button {
          model.productArea = "accounts"
        } label: {
          Label("Connections", systemImage: "person.crop.circle")
        }
        .buttonStyle(.borderless)
        .foregroundStyle(model.productArea == "accounts" ? Color.accentColor : Color.primary)

        Button {
          model.productArea = "activity"
          Task { await model.loadRecentTasks() }
        } label: {
          Label("Activity", systemImage: "clock")
        }
        .buttonStyle(.borderless)
        .foregroundStyle(model.productArea == "activity" ? Color.accentColor : Color.primary)

        Button {
          model.projectDraftName = ""
          model.cursorFolderDraft = ""
          model.showCreateProject = true
        } label: {
          Label("New Project", systemImage: "plus")
        }
        .buttonStyle(.borderless)

        Button {
          openSettings()
        } label: {
          Label("Settings", systemImage: "gearshape")
        }
        .buttonStyle(.borderless)

        Menu {
          Toggle("Show archived projects", isOn: $model.showArchivedProjects)
        } label: {
          Image(systemName: "ellipsis.circle")
        }
        .menuStyle(.borderlessButton)
        .frame(width: 28)
      }
      .padding(.horizontal, 14)
      .padding(.vertical, 12)
    }
  }

  private var activeProjects: [ProjectRow] {
    model.projects.filter { $0.archivedAt == nil && !ProviderCatalog.isDevelopmentProject($0.name) }
  }

  private var developmentProjects: [ProjectRow] {
    model.projects.filter { $0.archivedAt == nil && ProviderCatalog.isDevelopmentProject($0.name) }
  }

  private var archivedProjects: [ProjectRow] {
    model.projects.filter { $0.archivedAt != nil }
  }

  private func projectRow(_ project: ProjectRow, secondary: Bool) -> some View {
    HStack(spacing: 8) {
      Text(project.name)
        .fontWeight(model.selectedProjectId == project.id ? .semibold : .regular)
        .foregroundStyle(secondary ? Color.secondary : Color.primary)
      Spacer(minLength: 4)
      if model.selectedProjectId == project.id {
        StatusBadge(text: "Active", tone: .accent)
      }
    }
    .tag(Optional(project.id))
    .contextMenu { projectMenu(project) }
  }

  @ViewBuilder
  private func projectMenu(_ project: ProjectRow) -> some View {
    Button("Rename") {
      model.selectedProjectId = project.id
      model.projectDraftName = project.name
      model.showRenameProject = true
    }
    if project.archivedAt == nil {
      Button("Archive") {
        model.selectedProjectId = project.id
        Task { await model.archiveSelected() }
      }
    } else {
      Button("Restore") {
        model.selectedProjectId = project.id
        Task { await model.restoreSelected() }
      }
    }
  }
}

struct ProjectDetailView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var statusEpoch = 0

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 18) {
        projectHeader

        if model.selectedProject?.archivedAt == nil, let project = model.selectedProject {
          LocalAccess(project: project).id(project.id)
        }

        sectionCard { memorySummary }

        DisclosureGroup("Optional: Window Automation (Accessibility)") {
          if model.accessibility != "trusted" {
            permissionBanner
          }

          sectionCard {
            VStack(alignment: .leading, spacing: 12) {
              Text("Applications")
                .font(.headline)
              appStatusRow(
                NativePresence.status(
                  kind: .chatgpt,
                  accessibilityTrusted: model.accessibility == "trusted",
                  projectSelected: model.selectedProjectId != nil && model.selectedProject?.archivedAt == nil
                ),
                openTitle: "Open ChatGPT",
                open: { model.openAssociatedChatGPT() }
              )
              appStatusRow(
                NativePresence.status(
                  kind: .cursor,
                  accessibilityTrusted: model.accessibility == "trusted",
                  projectSelected: model.selectedProjectId != nil && model.selectedProject?.archivedAt == nil
                ),
                openTitle: "Open Cursor",
                open: { model.openAssociatedCursor() }
              )
            }
          }
          .id(statusEpoch)

          sectionCard { associationSummary }
        }

        sectionCard { continueWorkingSection }

        sectionCard {
          VStack(alignment: .leading, spacing: 10) {
            Text("Transfer")
              .font(.headline)
            HStack(spacing: 12) {
              Button("Send to Cursor") { Task { await model.sendToCursor() } }
                .buttonStyle(.bordered)
                .controlSize(.large)
                .disabled(!model.canTransfer)
              Button("Return to ChatGPT") { Task { await model.returnToChatGPT() } }
                .buttonStyle(.bordered)
                .controlSize(.large)
                .disabled(!model.canTransfer)
              Button("Connect applications") { model.prepareConnectSheet() }
                .buttonStyle(.bordered)
                .disabled(!canAssociate)
            }
          }
        }

        if !model.notice.isEmpty {
          noticeBanner
        }

        if !model.drafts.isEmpty {
          pendingReviewBanner
        }

        sectionCard { recentActivity }
      }
      .padding(24)
      .frame(maxWidth: 760, alignment: .leading)
    }
    .onAppear {
      statusEpoch += 1
    }
  }

  private var canAssociate: Bool {
    model.selectedProjectId != nil && model.selectedProject?.archivedAt == nil
  }

  private var projectHeader: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let project = model.selectedProject, project.archivedAt == nil {
        HStack(alignment: .firstTextBaseline, spacing: 10) {
          Text(project.name)
            .font(.largeTitle.weight(.semibold))
          StatusBadge(text: "Active project", tone: .accent)
        }
        Text("View connected apps and shared project memory.")
          .font(.callout)
          .foregroundStyle(.secondary)
      } else if model.selectedProject?.archivedAt != nil {
        Text(model.selectedProject?.name ?? "Project")
          .font(.largeTitle.weight(.semibold))
        emptyState(
          title: "This project is archived",
          detail: "Restore it from the project menu to transfer or authorize memory."
        )
      } else {
        Text("Select a project")
          .font(.largeTitle.weight(.semibold))
        emptyState(
          title: "No project selected",
          detail: "Create a project or choose one from the list to begin."
        )
      }
    }
  }

  private var noticeBanner: some View {
    let tone = noticeTone(model.notice)
    return HStack(alignment: .top, spacing: 10) {
      Image(systemName: tone.icon)
        .foregroundStyle(tone.color)
      Text(model.notice)
        .font(.callout)
        .textSelection(.enabled)
      Spacer(minLength: 0)
    }
    .padding(12)
    .background(tone.color.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private var pendingReviewBanner: some View {
    HStack(alignment: .top, spacing: 10) {
      Image(systemName: "tray.full")
        .foregroundStyle(.orange)
      Text("\(model.drafts.count) draft\(model.drafts.count == 1 ? "" : "s") pending review. A draft is not shared until you approve it.")
        .font(.callout)
      Spacer(minLength: 0)
    }
    .padding(12)
    .background(Color.orange.opacity(0.12), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private func noticeTone(_ text: String) -> NoticeTone {
    let lowered = text.lowercased()
    if lowered.contains("draft") || lowered.contains("pending") || lowered.contains("not authorized") {
      return NoticeTone(icon: "clock", color: .orange)
    }
    if lowered.contains("saved") || lowered.contains("authorized") || lowered.contains("approved") || lowered.contains("authorization") {
      return NoticeTone(icon: "checkmark.circle", color: .green)
    }
    return NoticeTone(icon: "info.circle", color: .secondary)
  }

  private func emptyState(title: String, detail: String) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(title)
        .font(.callout.weight(.medium))
      Text(detail)
        .font(.callout)
        .foregroundStyle(.secondary)
    }
    .padding(12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.quaternary.opacity(0.28), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private func sectionCard<Content: View>(@ViewBuilder content: () -> Content) -> some View {
    content()
      .padding(14)
      .frame(maxWidth: .infinity, alignment: .leading)
      .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
  }

  private var permissionBanner: some View {
    HStack(alignment: .top, spacing: 12) {
      VStack(alignment: .leading, spacing: 4) {
        Text("Accessibility permission required")
          .font(.headline)
        Text("ContextBridge needs Accessibility to read and insert text in ChatGPT and Cursor. It never presses Send.")
          .font(.callout)
          .foregroundStyle(.secondary)
      }
      Spacer()
      Button("Open Settings") { model.openAccessibilitySettings() }
      Button("Recheck") { model.recheckAccessibility(prompt: false) }
    }
    .padding(14)
    .background(.quaternary.opacity(0.45), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private func appStatusRow(_ status: NativeAppStatus, openTitle: String, open: @escaping () -> Void) -> some View {
    HStack(alignment: .center, spacing: 10) {
      Circle()
        .fill(statusColor(status.state))
        .frame(width: 8, height: 8)
      VStack(alignment: .leading, spacing: 2) {
        HStack(spacing: 8) {
          Text(status.name)
            .font(.headline)
          StatusBadge(text: status.state, tone: badgeTone(for: status.state))
        }
        if !status.detail.isEmpty {
          Text(status.detail)
            .font(.caption)
            .foregroundStyle(.secondary)
        }
      }
      Spacer()
      Button(openTitle, action: open)
        .buttonStyle(.bordered)
        .disabled(!canAssociate)
    }
    .padding(.vertical, 2)
  }

  private func badgeTone(for state: String) -> BadgeTone {
    switch state {
    case "Available", "Connected", "Project linked": return .good
    case "Permission required", "Setup required": return .warn
    default: return .neutral
    }
  }

  private var continueWorkingSection: some View {
    let appTitle = desktopChatApps.first { $0.id == model.targetClient }?.title ?? "an application"
    return VStack(alignment: .leading, spacing: 8) {
      Text("Continue working")
        .font(.headline)
      Text("Select the destination application, then continue. ContextBridge authorizes only this project for that application. It does not submit a message.")
        .font(.callout)
        .foregroundStyle(.secondary)
      Picker("Choose your AI", selection: $model.targetClient) {
        ForEach(desktopChatApps) { item in
          Text(item.title).tag(item.id)
        }
      }
      .frame(width: 240)
      .onChange(of: model.targetClient) { _, _ in
        model.selectActiveSessionForTarget()
      }
      Picker("Capture", selection: $model.capturePolicy) {
        Text("Allow app saves").tag("automatic_draft")
        Text("Manual capture").tag("manual")
      }
      .frame(width: 240)
      .onChange(of: model.capturePolicy) { _, policy in
        guard model.capturePolicyReady else { return }
        Task { await model.saveCapturePolicy(policy) }
      }
      Text(model.capturePolicy == "manual"
        ? "Manual capture stores only what you save in ContextBridge. Application drafts stay off."
        : "Applications may save memory using this project’s sharing setting.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Button("Continue in \(appTitle)") {
          Task { await model.continueWorking() }
        }
        .buttonStyle(.borderedProminent)
        .disabled(!canAssociate)
        if !model.canAutoShare {
          Button("Authorize memory") { Task { await model.reviewAndActivate() } }
            .buttonStyle(.bordered)
            .disabled(!canAssociate)
        }
      }
      HStack(alignment: .firstTextBaseline, spacing: 8) {
        StatusBadge(
          text: model.authorizationSummary.contains("authorized to read") ? "Authorized" : "Not authorized",
          tone: model.authorizationSummary.contains("authorized to read") ? .good : .warn
        )
        Text(model.authorizationSummary)
          .font(.callout)
      }
      Text("Copied is not inserted, inserted is not submitted, and neither one is retrieval.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
  }

  private var associationSummary: some View {
    VStack(alignment: .leading, spacing: 6) {
      labeledStatus("ChatGPT project", model.chatgptProjectName() == nil ? "Project not linked" : "Name stored")
      labeledStatus("ChatGPT conversation", model.linkedBinding("chatgpt") == nil ? "Conversation not linked" : "Conversation linked")
      labeledStatus("Cursor workspace", cursorWorkspaceStatus())
      labeledStatus("Cursor conversation", "Unsupported")
      DisclosureGroup("Association details") {
        if let name = model.chatgptProjectName() {
          Text("ChatGPT project name: \(name)")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        if let path = model.cursorFolderPath() {
          Text("Cursor folder: \(NativeOrchestration.folderLabel(path))")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        Text("A ChatGPT project name is not a project id. A Cursor folder is not an Agent conversation.")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
    }
  }

  private func cursorWorkspaceStatus() -> String {
    guard let path = model.cursorFolderPath() else { return "Project not linked" }
    return FileManager.default.fileExists(atPath: path) ? "Folder present" : "Folder missing"
  }

  private func labeledStatus(_ title: String, _ value: String) -> some View {
    HStack {
      Text(title)
      Spacer()
      Text(value)
        .foregroundStyle(.secondary)
    }
    .font(.callout)
  }

  private func statusColor(_ state: String) -> Color {
    switch state {
    case "Available", "Connected", "Project linked": return .green
    case "Permission required", "Setup required": return .orange
    default: return Color.secondary.opacity(0.45)
    }
  }

  private var recentActivity: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        Text("Recent activity")
          .font(.headline)
        Spacer()
        Button("All activity") {
          model.productArea = "activity"
          Task { await model.loadRecentTasks() }
        }
        .buttonStyle(.plain)
        .foregroundStyle(.secondary)
      }
      if model.recentTasks.isEmpty {
        emptyState(
          title: "No transfers yet",
          detail: "Send to Cursor or Return to ChatGPT will list the first transfer here."
        )
      } else {
        ForEach(model.recentTasks.prefix(3)) { task in
          VStack(alignment: .leading, spacing: 2) {
            Text("\(ProductCopy.appName(task.sourceClient)) → \(ProductCopy.appName(task.destinationClient))")
              .font(.callout.weight(.medium))
            Text(ProductCopy.preview(task.text))
              .font(.callout)
              .foregroundStyle(.secondary)
              .lineLimit(2)
            Text("\(ProductCopy.transferStatus(task)) · \(ProductCopy.timestamp(task.createdAt))")
              .font(.caption)
              .foregroundStyle(.secondary)
          }
          .padding(.vertical, 4)
        }
      }
    }
  }

  private var memorySummary: some View {
    ProjectMemoryView().id(model.selectedProjectId)
  }
}

struct ProjectMemoryView: View {
  @State private var importingGPT = false
  @Environment(\.scenePhase) private var phase
  @FocusState private var editingNote: Bool
  @State private var refreshError = false
  @State private var refreshKey = UUID()

  private func refresh(_ id: String) async {
    let query = model.query, source = model.filterClient
    do {
      let messages = try await model.api.memory(projectId: id, clientId: source, query: query, status: "approved")
      let drafts = try await model.api.memory(projectId: id, clientId: source, query: query, status: "draft")
      guard !Task.isCancelled, model.selectedProjectId == id, model.query == query, model.filterClient == source else { return }
      if model.messages != messages { model.messages = messages }
      if model.drafts != drafts { model.drafts = drafts }
      refreshError = false
    } catch { if !Task.isCancelled { refreshError = true } }
    if !Task.isCancelled { await model.refreshAccess(id) }
  }

  @State private var adding = false
  @State private var note = ""
  @State private var saving = false
  @State private var source = "chatgpt"
  @EnvironmentObject private var model: ContextModel
  @State private var expanded: Set<String> = []

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline) {
        Text("Memory")
          .font(.headline)
        Spacer()
        Button("Refresh") { editingNote = false; refreshKey = UUID() }
          .disabled(model.selectedProjectId == nil)
        Button("Import ChatGPT…") { importingGPT = true }
          .disabled(model.selectedProjectId == nil)
          .sheet(isPresented: $importingGPT, onDismiss: { refreshKey = UUID() }) {
            if let id = model.selectedProjectId { ChatGPTImportSheet(project: id) }
          }
        Button("Add memory") { adding.toggle() }
          .disabled(model.selectedProjectId == nil || saving)
        StatusBadge(text: "\(model.messages.count) approved", tone: .good)
        StatusBadge(text: "\(model.drafts.count) draft\(model.drafts.count == 1 ? "" : "s")", tone: model.drafts.isEmpty ? .neutral : .warn)
      }
      if refreshError { Text("Could not refresh memory. Retrying…").font(.caption) }
      if adding, let id = model.selectedProjectId {
        TextEditor(text: $note).focused($editingNote).frame(height: 76).border(Color.secondary.opacity(0.4))
        HStack {
          Picker("Record under", selection: $source) {
            Text("Codex").tag("chatgpt")
            Text("Cursor").tag("cursor")
          }.frame(width: 230)
          Button("Cancel") { note = ""; adding = false }.disabled(saving)
          Button(model.sharingByProject[id] == true ? "Save and share" : "Save draft") {
            saving = true
            Task {
              defer { saving = false }
              await model.perform {
                let saved = try await model.api.note(id, text: note, client: source)
                guard model.selectedProjectId == id else { return }
                note = ""; adding = false
                model.query = ""; model.filterClient = ""
                try await model.loadProject(id)
                model.notice = saved.authorizationStatus == "approved" ? "Saved to approved memory." : "Saved as a draft for review."
              }
            }
          }.disabled(saving || note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || model.sharingByProject[id] == nil)
        }
      }
      Text(model.selectedProject?.name ?? "Select a project")
        .foregroundStyle(.secondary)
      HStack {
        TextField("Search memory", text: $model.query)
        Picker("Source", selection: $model.filterClient) {
          Text("All sources").tag("")
          Text("Codex").tag("chatgpt")
          Text("Cursor").tag("cursor")
          Text("Claude").tag("claude-desktop")
        }
        .frame(width: 140)
        Button("Search") {
          guard let id = model.selectedProjectId else { return }
          Task { try? await model.loadProject(id) }
        }
        Button("Preview context") { Task { await model.previewProjectContext() } }
      }
      Text("Packet messages cannot be deleted here. Draft and approved memory records can.")
        .font(.caption)
        .foregroundStyle(.secondary)
      if !model.contextPreview.isEmpty {
        Text("Context preview")
          .font(.caption)
          .foregroundStyle(.secondary)
        Text(model.contextPreview)
          .font(.callout)
          .textSelection(.enabled)
      }
      if model.selectedProjectId == nil {
        emptyMemoryState(
          title: "Select a project",
          detail: "Memory appears after you choose a project."
        )
      } else if model.messages.isEmpty && model.drafts.isEmpty {
        emptyMemoryState(
          title: "No shared memory yet",
          detail: "Approved records and drafts for this project will appear here."
        )
      }
      ForEach((model.messages + model.drafts).sorted {
        ($0.capturedAt ?? "", $0.id) > ($1.capturedAt ?? "", $1.id)
      }) { message in
        memoryRecord(message, approved: message.authorizationStatus == "approved")
      }
    }
    .task(id: "\(phase)-\(editingNote)-\(refreshKey)-\(model.selectedProjectId ?? "")") {
      guard phase == .active, !editingNote, let id = model.selectedProjectId else { return }
      while !Task.isCancelled {
        await refresh(id)
        do { try await Task.sleep(for: .seconds(3)) } catch { return }
      }
    }
  }

  private func memoryRecord(_ message: MemoryRow, approved: Bool) -> some View {
    let open = expanded.contains(message.id)
    let shared = model.sharingByProject[model.selectedProjectId ?? ""] == true
    let source = message.captureMethod == "manual" && message.sourceModel == "ContextBridge note" ? "ContextBridge"
      : (["chatgpt", "codex"].contains(message.sourceClient) ? "Codex" : ProductCopy.appName(message.sourceClient))
    return VStack(alignment: .leading, spacing: 4) {
      Button {
        if open { expanded.remove(message.id) } else { expanded.insert(message.id) }
      } label: {
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 8) {
            StatusBadge(text: source, tone: .accent)
            if let date = ProductCopy.parsedDate(message.capturedAt ?? "") {
              Text(date, format: .dateTime.hour().minute()).font(.caption).foregroundStyle(.secondary)
                .help(ProductCopy.timestamp(message.capturedAt))
            }
            Spacer()
            StatusBadge(text: approved ? (shared ? "Shared" : "Approved") : "Draft", tone: approved ? .good : .warn)
          }
          Text(ProductCopy.preview(message.text))
            .font(.callout)
            .foregroundStyle(.secondary)
            .lineLimit(open ? nil : 2)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .buttonStyle(.plain)
      if open {
        Text(message.text).textSelection(.enabled)
        Text("Project memory. Source: \(source). Capture: \(message.captureMethod). Status: \(message.authorizationStatus ?? (approved ? "approved" : "draft")).")
          .font(.caption)
          .foregroundStyle(.secondary)
        HStack {
          if !approved {
            Button("Approve") { Task { await model.approveDraft(message.id) } }
          }
          Button("Delete") { Task { await model.deleteMemory(message.id) } }
        }
      }
    }
    .padding(10)
    .background(.quaternary.opacity(0.22), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }

  private func emptyMemoryState(title: String, detail: String) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(title)
        .font(.callout.weight(.medium))
      Text(detail)
        .font(.callout)
        .foregroundStyle(.secondary)
    }
    .padding(12)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.quaternary.opacity(0.28), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
  }
}

struct ActivityView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var expanded: Set<String> = []
  @State private var receipts: [String: [ReceiptRow]] = [:]

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 22) {
        Text("Activity")
          .font(.largeTitle.weight(.semibold))
        Text(model.selectedProject?.name ?? "Select a project")
          .foregroundStyle(.secondary)

        sectionTitle("Transfers")
        if model.recentTasks.isEmpty {
          Text("No transfers for this project yet.")
            .foregroundStyle(.secondary)
        } else {
          ForEach(model.recentTasks) { task in
            transferRow(task)
          }
        }

        sectionTitle("Drafts")
        if model.drafts.isEmpty {
          Text("No drafts waiting for approval.")
            .foregroundStyle(.secondary)
        } else {
          ForEach(model.drafts) { draft in
            memoryRow(draft, approved: false)
          }
        }

        sectionTitle("Approved memory")
        if model.messages.isEmpty {
          Text("No approved memory in this project yet.")
            .foregroundStyle(.secondary)
        } else {
          ForEach(model.messages) { message in
            memoryRow(message, approved: true)
          }
        }
      }
      .padding(28)
      .frame(maxWidth: 760, alignment: .leading)
    }
    .task {
      await model.loadRecentTasks()
      if let id = model.selectedProjectId { try? await model.loadProject(id) }
    }
  }

  private func sectionTitle(_ title: String) -> some View {
    Text(title).font(.headline)
  }

  private func transferRow(_ task: HandoffRow) -> some View {
    let open = expanded.contains(task.id)
    return VStack(alignment: .leading, spacing: 6) {
      Button {
        toggle(task.id)
        if !open {
          Task { await loadReceipts(task.id) }
        }
      } label: {
        VStack(alignment: .leading, spacing: 3) {
          Text("\(ProductCopy.appName(task.sourceClient)) → \(ProductCopy.appName(task.destinationClient))")
            .font(.callout.weight(.medium))
            .foregroundStyle(.primary)
          Text(ProductCopy.preview(task.text))
            .font(.callout)
            .foregroundStyle(.secondary)
            .lineLimit(open ? nil : 2)
          Text("\(ProductCopy.transferStatus(task)) · \(ProductCopy.timestamp(task.createdAt))")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .buttonStyle(.plain)

      if open {
        Text(task.text)
          .textSelection(.enabled)
        if let result = task.resultText, !result.isEmpty {
          Text("Returned report")
            .font(.caption)
            .foregroundStyle(.secondary)
          Text(result)
            .textSelection(.enabled)
        }
        Text(provenance(task))
          .font(.caption)
          .foregroundStyle(.secondary)
        Text("Approval: \(task.resultStatus == "approved" ? "approved" : task.resultStatus == "draft" ? "draft, not shared" : "no result yet")")
          .font(.caption)
          .foregroundStyle(.secondary)
        if task.lifecycle == "created" || task.lifecycle == "delivered" {
          Text("Delivery was not verified. Cancel this task or run the transfer again. Insertion is not execution.")
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        if task.resultStatus == "draft" {
          Button("Approve result") { Task { await model.approveLatestTaskResult() } }
        }
        if task.lifecycle != "completed" && task.lifecycle != "cancelled" {
          Button("Cancel task") { Task { await model.cancelTask(task.id) } }
        }
        if let rows = receipts[task.id], !rows.isEmpty {
          DisclosureGroup("Technical receipt") {
            ForEach(rows) { row in
              Text("\(row.checkName): \(row.detail)")
                .font(.caption)
                .foregroundStyle(.secondary)
            }
          }
        }
      }
    }
    .padding(.vertical, 6)
  }

  private func memoryRow(_ message: MemoryRow, approved: Bool) -> some View {
    let open = expanded.contains(message.id)
    return VStack(alignment: .leading, spacing: 6) {
      Button {
        toggle(message.id)
      } label: {
        VStack(alignment: .leading, spacing: 3) {
          Text("\(ProductCopy.appName(message.sourceClient)) · \(approved ? "Approved" : "Draft")")
            .font(.callout.weight(.medium))
            .foregroundStyle(.primary)
          Text(ProductCopy.preview(message.text))
            .font(.callout)
            .foregroundStyle(.secondary)
            .lineLimit(open ? nil : 2)
          Text(ProductCopy.timestamp(message.capturedAt))
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .buttonStyle(.plain)
      if open {
        Text(message.text).textSelection(.enabled)
        Text("Source: \(ProductCopy.appName(message.sourceClient)). Role: \(message.role). Status: \(message.authorizationStatus ?? (approved ? "approved" : "draft")).")
          .font(.caption)
          .foregroundStyle(.secondary)
        if !approved {
          Button("Approve") { Task { await model.approveDraft(message.id) } }
        }
      }
    }
    .padding(.vertical, 6)
  }

  private func provenance(_ task: HandoffRow) -> String {
    var parts = [
      "Source \(ProductCopy.appName(task.sourceClient))",
      "Destination \(ProductCopy.appName(task.destinationClient))",
    ]
    if task.conversationCheck == "thread_id" {
      parts.append("Conversation verified")
    } else if task.conversationCheck == "content_fallback" {
      parts.append("Checked by visible text, not a conversation id")
    }
    if let detail = task.failureDetail, !detail.isEmpty {
      parts.append(detail)
    }
    return parts.joined(separator: " · ")
  }

  private func toggle(_ id: String) {
    if expanded.contains(id) { expanded.remove(id) } else { expanded.insert(id) }
  }

  private func loadReceipts(_ id: String) async {
    receipts[id] = (try? await model.api.receipts(handoffId: id)) ?? []
  }
}

struct ConnectApplicationsSheet: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("Connect applications")
        .font(.title2.weight(.semibold))
      Text("A ContextBridge project is not a ChatGPT project, a ChatGPT conversation, a Cursor workspace, or a Cursor Agent conversation. Open the ChatGPT Create project dialog, press Create project in ChatGPT yourself, then save the exact name. ContextBridge does not press Create project. A project name is not a project id.")
        .foregroundStyle(.secondary)
      if let project = model.selectedProject { LocalAccess(project: project).id(project.id) }
      TextField("ChatGPT project name", text: $model.chatgptProjectDraft)
        .textFieldStyle(.roundedBorder)
      Button("Open ChatGPT Create project") {
        let name = model.chatgptProjectDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        model.notice = NativeOrchestration.beginChatGPTProjectCreate(named: name.isEmpty ? (model.selectedProject?.name ?? "") : name)
      }
      TextField("ChatGPT conversation link", text: $model.chatgptLinkDraft)
        .textFieldStyle(.roundedBorder)
      HStack {
        Text(model.cursorFolderDraft.isEmpty ? "No Cursor folder chosen" : NativeOrchestration.folderLabel(model.cursorFolderDraft))
          .foregroundStyle(.secondary)
          .lineLimit(2)
        Spacer()
        Button("Choose Cursor folder") { model.chooseCursorFolder() }
      }
      Text("Cursor has no Agent conversation id. Associating a folder does not bind a chat.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Spacer()
        Button("Skip") { model.showConnectApplications = false }
        Button("Save associations") { Task { await model.saveNativeAssociations() } }
          .keyboardShortcut(.defaultAction)
      }
    }
    .padding(24)
    .frame(width: 460)
  }
}

struct NewProjectSheet: View {
  @Binding var name: String
  @Binding var folder: String
  let chooseFolder: () -> Void
  let confirm: () -> Void
  let cancel: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("New Project").font(.title2.weight(.semibold))
      TextField("Project name", text: $name)
        .textFieldStyle(.roundedBorder)
      HStack {
        Text(folder.isEmpty ? "No Cursor folder chosen" : NativeOrchestration.folderLabel(folder))
          .foregroundStyle(.secondary)
          .lineLimit(2)
        Spacer()
        Button("Choose Cursor folder", action: chooseFolder)
      }
      Text("A Cursor folder is optional. Associating a folder does not bind an Agent conversation.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Spacer()
        Button("Cancel", action: cancel)
        Button("Create", action: confirm)
          .keyboardShortcut(.defaultAction)
          .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }
    }
    .padding(24)
    .frame(width: 420)
  }
}

struct ProjectNameSheet: View {
  let title: String
  let actionTitle: String
  @Binding var name: String
  let confirm: () -> Void
  let cancel: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text(title).font(.title2.weight(.semibold))
      TextField("Project name", text: $name)
        .textFieldStyle(.roundedBorder)
      HStack {
        Spacer()
        Button("Cancel", action: cancel)
        Button(actionTitle, action: confirm)
          .keyboardShortcut(.defaultAction)
          .disabled(name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      }
    }
    .padding(24)
    .frame(width: 360)
  }
}

struct RecoverySheet: View {
  let message: String
  let openChatGPT: () -> Void
  let dismiss: () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("Conversation not verified")
        .font(.title2.weight(.semibold))
      Text(message)
        .foregroundStyle(.secondary)
      Text("The report was not inserted. Open the original ChatGPT conversation and paste it yourself. Send is never pressed.")
        .font(.callout)
      HStack {
        Spacer()
        Button("Close", action: dismiss)
        Button("Open ChatGPT", action: openChatGPT)
          .keyboardShortcut(.defaultAction)
      }
    }
    .padding(24)
    .frame(width: 420)
  }
}

func openSettings() {
  NSApp.activate(ignoringOtherApps: true)
  NotificationCenter.default.post(name: .contextBridgeSettings, object: nil)
  NSApp.sendAction(Selector(("showSettingsWindow:")), to: nil, from: nil)
}

private enum BadgeTone {
  case accent, good, warn, neutral

  var color: Color {
    switch self {
    case .accent: return .accentColor
    case .good: return .green
    case .warn: return .orange
    case .neutral: return .secondary
    }
  }
}

private struct NoticeTone {
  let icon: String
  let color: Color
}

private struct StatusBadge: View {
  let text: String
  let tone: BadgeTone

  var body: some View {
    Text(text)
      .font(.caption.weight(.semibold))
      .padding(.horizontal, 8)
      .padding(.vertical, 3)
      .foregroundStyle(tone.color)
      .background(tone.color.opacity(0.14), in: Capsule())
  }
}

private struct LocalAccess: View {
  @EnvironmentObject var model: ContextModel
  let project: ProjectRow
  @State private var pending: LocalGrant?
  @State private var failure = ""

  func refresh() async {
    await model.refreshAccess(project.id)
    failure = ""
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack {
        Text("Local MCP access").font(.headline)
        Button("Refresh") { Task { await refresh() } }
          .buttonStyle(.bordered)
      }
      Text("Local MCP connects Cursor and Codex in local workspace sessions. ChatGPT on the web cannot use local stdio MCP. It needs a separate MCP connection through a Secure MCP Tunnel or an HTTPS endpoint.")
        .font(.caption).foregroundStyle(.secondary)
      if let error = model.accessErrors[project.id] { Text(error).font(.caption) }
      if let grants = model.localGrants {
        ForEach(["cursor", "chatgpt"], id: \.self) { client in
          HStack(spacing: 10) {
            Text(client == "cursor" ? "Cursor" : "Codex")
              .font(.callout.weight(.medium))
            Spacer()
            if let grant = grants.first(where: { $0.clientId == client }) {
              let connected = grant.projectIds.contains(project.id)
              StatusBadge(text: connected ? "Connected" : "Disconnected", tone: connected ? .good : .neutral)
              if connected, let rows = model.syncActivity[project.id] {
                Text(rows.first { $0.clientId == client }?.summary ?? "No activity yet")
                  .font(.caption).foregroundStyle(.secondary)
              }
              if connected {
                Button("Revoke") { pending = grant }
                  .buttonStyle(.bordered)
              } else {
                Button("Connect") { pending = grant }
                  .buttonStyle(.borderedProminent)
              }
            } else {
              StatusBadge(text: "Credential unavailable", tone: .warn)
            }
          }
          .padding(.vertical, 4)
        }
      } else if failure.isEmpty {
        Text("Checking Cursor and Codex access…")
          .font(.callout)
          .foregroundStyle(.secondary)
      }
      Divider()
      if let enabled = model.sharingByProject[project.id] {
        Toggle("Auto-share between connected local apps", isOn: Binding(
          get: { enabled },
          set: { value in
            Task {
              do {
                model.sharingByProject[project.id] = try await model.api.sharing(project.id, enable: value).autoShare
                failure = ""
              } catch { failure = error.localizedDescription }
            }
          }))
        Text(enabled
          ? "Connected apps can read approved project memory immediately. New saves are approved unless flagged."
          : "Require approval (drafts). Approve each note and authorize a session to share it.")
          .font(.caption)
      }
      if !failure.isEmpty { Text(failure).foregroundStyle(.red) }
    }
    .padding(14)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    .task(id: project.id) { await refresh() }
    .alert(item: $pending) { grant in
      let revoke = grant.projectIds.contains(project.id)
      let action = revoke ? "Revoke" : "Grant"
      let client = grant.clientId == "cursor" ? "Cursor" : "Codex"
      return Alert(title: Text("\(action) \(client) access to \(project.name)?"),
        message: Text("This changes project access for the local credential. Auto-share gives connected apps access to approved memory."),
        primaryButton: .default(Text(action)) {
          Task {
            do { _ = try await model.api.changeAccess(grant, project: project.id); await refresh() }
            catch { failure = error.localizedDescription }
          }
        }, secondaryButton: .cancel())
    }
  }
}

private struct ChatGPTImportSheet: View {
  struct Preview: Decodable {
    struct Item: Decodable, Identifiable {
      struct Part: Decodable { let role, text: String }
      let id, kind, label: String
      let messages: [Part]
      let findings: [String]
    }
    let previewId: String
    let projectName: String?
    let items: [Item]
  }
  struct ResultIDs: Decodable { let messageIds: [String] }

  let project: String
  @EnvironmentObject private var model: ContextModel
  @Environment(\.dismiss) private var dismiss
  @State private var paths = [String]()
  @State private var preview: Preview?
  @State private var selected = Set<String>()
  @State private var acknowledged = false
  @State private var busy = false
  @State private var errorText = ""

  var body: some View {
    VStack(alignment: .leading) {
      Text("Import ChatGPT into \(model.projects.first { $0.id == project }?.name ?? project)").font(.headline)
      Text("Choose an extracted export folder, a project folder, or text files. New records need separate approval. Existing records stay unchanged.")
      Button("Choose folder or files…") {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = true
        panel.resolvesAliases = false
        guard panel.runModal() == .OK else { return }
        paths = panel.urls.map(\.path)
        preview = nil
        selected.removeAll()
        acknowledged = false
        busy = true
        Task { await request(nil) }
      }
      if !errorText.isEmpty { Text(errorText).foregroundStyle(.red) }
      if let name = preview?.projectName { Text("Source project: \(name)") }
      List(preview?.items ?? []) { item in
        Toggle(isOn: Binding(get: { selected.contains(item.id) }, set: { on in
          if on { selected.insert(item.id) } else { selected.remove(item.id) }
          acknowledged = false
        })) { Text("\(item.kind) · \(item.label)") }
        if !item.findings.isEmpty { Text(item.findings.joined(separator: ", ")).foregroundStyle(.orange) }
        DisclosureGroup("Review text") {
          ForEach(item.messages.indices, id: \.self) { i in
            Text(item.messages[i].role).font(.caption)
            Text(verbatim: item.messages[i].text).textSelection(.enabled)
          }
        }
      }
      let flagged = preview?.items.contains { selected.contains($0.id) && !$0.findings.isEmpty } ?? false
      if flagged { Toggle("I reviewed the selected privacy findings", isOn: $acknowledged) }
      HStack {
        Button("Cancel") { dismiss() }
        Spacer()
        Button("Import selected (\(selected.count))") {
          busy = true
          Task { await request(preview) }
        }.disabled(selected.isEmpty || (flagged && !acknowledged) || project != model.selectedProjectId)
      }
    }.padding().frame(width: 600, height: 520).disabled(busy).interactiveDismissDisabled(busy)
  }

  private func request(_ reviewed: Preview?) async {
    defer { busy = false }
    errorText = ""
    var body: [String: Any] = ["projectId": project, "paths": paths]
    do {
      if let reviewed {
        body["previewId"] = reviewed.previewId
        body["itemIds"] = Array(selected)
        body["acknowledgeFindings"] = acknowledged
        body["confirm"] = true
        let _: ResultIDs = try await model.api.send("POST", "/api/v1/chatgpt/import", body)
        dismiss()
      } else {
        preview = try await model.api.send("POST", "/api/v1/chatgpt/preview", body) as Preview
      }
    } catch { errorText = error.localizedDescription }
  }
}
