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
            Text(project.name)
              .tag(Optional(project.id))
              .contextMenu { projectMenu(project) }
          }
        }
        if !developmentProjects.isEmpty {
          Section("Development") {
            ForEach(developmentProjects) { project in
              Text(project.name)
                .foregroundStyle(.secondary)
                .tag(Optional(project.id))
                .contextMenu { projectMenu(project) }
            }
          }
        }
        if model.showArchivedProjects {
          Section("Archived") {
            ForEach(archivedProjects) { project in
              Text(project.name)
                .foregroundStyle(.secondary)
                .tag(Optional(project.id))
                .contextMenu { projectMenu(project) }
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
      VStack(alignment: .leading, spacing: 16) {
        if model.accessibility != "trusted" {
          permissionBanner
        }

        if let project = model.selectedProject, project.archivedAt == nil {
          Text(project.name)
            .font(.largeTitle.weight(.semibold))
          LocalAccess(project: project).id(project.id)
        } else if model.selectedProject?.archivedAt != nil {
          Text(model.selectedProject?.name ?? "Project")
            .font(.largeTitle.weight(.semibold))
          Text("This project is archived. Restore it from the project menu to transfer.")
            .foregroundStyle(.secondary)
        } else {
          Text("Select a project")
            .font(.largeTitle.weight(.semibold))
          Text("Create a project to begin.")
            .foregroundStyle(.secondary)
        }

        VStack(alignment: .leading, spacing: 10) {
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
        .id(statusEpoch)

        associationSummary

        continueWorkingSection

        HStack(spacing: 12) {
          Button("Send to Cursor") { Task { await model.sendToCursor() } }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(!model.canTransfer)
          Button("Return to ChatGPT") { Task { await model.returnToChatGPT() } }
            .buttonStyle(.bordered)
            .controlSize(.large)
            .disabled(!model.canTransfer)
          Button("Connect applications") { model.prepareConnectSheet() }
            .disabled(!canAssociate)
        }

        if !model.notice.isEmpty {
          Text(model.notice)
            .font(.callout)
            .foregroundStyle(.secondary)
            .textSelection(.enabled)
        }

        recentActivity
        memorySummary
      }
      .padding(24)
      .frame(maxWidth: 720, alignment: .leading)
    }
    .onAppear {
      statusEpoch += 1
    }
  }

  private var canAssociate: Bool {
    model.selectedProjectId != nil && model.selectedProject?.archivedAt == nil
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
    HStack(alignment: .firstTextBaseline, spacing: 10) {
      Circle()
        .fill(statusColor(status.state))
        .frame(width: 8, height: 8)
      VStack(alignment: .leading, spacing: 2) {
        HStack {
          Text(status.name)
            .font(.headline)
          Text(status.state)
            .foregroundStyle(.secondary)
        }
        if !status.detail.isEmpty {
          Text(status.detail)
            .font(.caption)
            .foregroundStyle(.secondary)
        }
      }
      Spacer()
      Button(openTitle, action: open)
        .disabled(!canAssociate)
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
        Text("Automatic drafts").tag("automatic_draft")
        Text("Manual capture").tag("manual")
      }
      .frame(width: 240)
      .onChange(of: model.capturePolicy) { _, policy in
        guard model.capturePolicyReady else { return }
        Task { await model.saveCapturePolicy(policy) }
      }
      Text(model.capturePolicy == "manual"
        ? "Manual capture stores only what you save in ContextBridge. Application drafts stay off."
        : "Applications may save drafts. A draft is not shared until you approve it.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Button("Continue in \(appTitle)") {
          Task { await model.continueWorking() }
        }
        .buttonStyle(.borderedProminent)
        .disabled(!canAssociate)
        Button("Authorize memory") { Task { await model.reviewAndActivate() } }
          .disabled(!canAssociate || model.selectedMessageIds.isEmpty)
      }
      Text(model.authorizationSummary)
        .font(.callout)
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
        Text("No transfers for this project yet.")
          .foregroundStyle(.secondary)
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
    ProjectMemoryView()
  }
}

struct ProjectMemoryView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var expanded: Set<String> = []

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Memory")
        .font(.headline)
      Text(model.selectedProject?.name ?? "Select a project")
        .foregroundStyle(.secondary)
      Text("\(model.messages.count) approved · \(model.drafts.count) draft\(model.drafts.count == 1 ? "" : "s")")
        .foregroundStyle(.secondary)
      HStack {
        TextField("Search memory", text: $model.query)
        Picker("Source", selection: $model.filterClient) {
          Text("All sources").tag("")
          Text("ChatGPT").tag("chatgpt")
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
      if model.messages.isEmpty && model.drafts.isEmpty {
        Text("No shared memory in this project yet.")
          .foregroundStyle(.secondary)
      }
      ForEach(model.drafts) { draft in
        memoryRecord(draft, approved: false)
      }
      ForEach(model.messages) { message in
        memoryRecord(message, approved: true)
      }
    }
  }

  private func memoryRecord(_ message: MemoryRow, approved: Bool) -> some View {
    let open = expanded.contains(message.id)
    return VStack(alignment: .leading, spacing: 4) {
      Button {
        if open { expanded.remove(message.id) } else { expanded.insert(message.id) }
      } label: {
        VStack(alignment: .leading, spacing: 2) {
          Text("\(ProductCopy.appName(message.sourceClient)) · \(approved ? "Approved" : "Draft") · \(message.role) · \(model.selectedProject?.name ?? "Project")")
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
        Text("Project memory. Source: \(ProductCopy.appName(message.sourceClient)). Capture: \(message.captureMethod). Status: \(message.authorizationStatus ?? (approved ? "approved" : "draft")).")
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
    .padding(.vertical, 4)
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

private struct LocalAccess: View {
  @EnvironmentObject var model: ContextModel
  let project: ProjectRow
  @State private var pending: LocalGrant?
  @State private var failure = ""

  func refresh() async {
    do { model.localGrants = try await model.api.grants(); failure = "" }
    catch { model.localGrants = nil; failure = error.localizedDescription }
  }

  var body: some View {
    VStack(alignment: .leading) {
      HStack {
        Text("Local MCP access").font(.headline)
        Button("Refresh") { Task { await refresh() } }
      }
      if let grants = model.localGrants {
        ForEach(["cursor", "chatgpt"], id: \.self) { client in
          HStack {
            Text(client == "cursor" ? "Cursor" : "ChatGPT/Codex")
            if let grant = grants.first(where: { $0.clientId == client }) {
              let connected = grant.projectIds.contains(project.id)
              Text(connected ? "Connected" : "No access")
              Button(connected ? "Revoke" : "Connect") { pending = grant }
            } else { Text("Credential unavailable") }
          }
        }
      }
      if !failure.isEmpty { Text(failure).foregroundStyle(.red) }
    }
    .task(id: project.id) { await refresh() }
    .alert(item: $pending) { grant in
      let revoke = grant.projectIds.contains(project.id)
      let action = revoke ? "Revoke" : "Grant"
      let client = grant.clientId == "cursor" ? "Cursor" : "ChatGPT/Codex"
      return Alert(title: Text("\(action) \(client) access to \(project.name)?"),
        message: Text("This changes project access for the local credential. Memory requires a separate approved session."),
        primaryButton: .default(Text(action)) {
          Task {
            do { _ = try await model.api.changeAccess(grant, project: project.id); await refresh() }
            catch { failure = error.localizedDescription }
          }
        }, secondaryButton: .cancel())
    }
  }
}
