import AppKit
import ApplicationServices
import Darwin
import SwiftUI

@main
struct ContextBridgeApp: App {
  @NSApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

  var body: some Scene {
    Window(AppVersion.windowTitle, id: "main") {
      TransferRoot()
        .environmentObject(appDelegate.model)
        .frame(minWidth: 780, minHeight: 520)
        .onReceive(NotificationCenter.default.publisher(for: NSApplication.willTerminateNotification)) { _ in
          appDelegate.model.stopOwnedCore()
        }
        .onReceive(NotificationCenter.default.publisher(for: .contextBridgeReveal)) { _ in
          appDelegate.revealMainWindow()
        }
        .onReceive(NotificationCenter.default.publisher(for: .contextBridgeSettings)) { _ in
          appDelegate.revealSettingsWindow()
        }
    }
    .defaultSize(width: 920, height: 620)
    .windowStyle(.titleBar)
    .commands {
      CommandGroup(replacing: .newItem) {}
      CommandGroup(replacing: .appSettings) {
        Button("Settings…") { openSettings() }
          .keyboardShortcut(",", modifiers: .command)
      }
    }
    Settings {
      ProductSettings()
        .environmentObject(appDelegate.model)
    }
    Window("Settings", id: "settings") {
      ProductSettings()
        .environmentObject(appDelegate.model)
        .frame(minWidth: 760, minHeight: 440)
    }
    .defaultSize(width: 640, height: 460)
    MenuBarExtra("ContextBridge", systemImage: "arrow.left.arrow.right") {
      MenuBarCommands(model: appDelegate.model)
    }
  }
}

struct MenuBarCommands: View {
  @ObservedObject var model: ContextModel

  var body: some View {
    Text("Current Project: \(model.selectedProject?.name ?? "None")")
    Button("Send to Cursor  \(HotKeyCenter.shared.spec(for: .sendToCursor).label)") {
      Task { await model.sendToCursor() }
    }
    .disabled(!model.canTransfer)
    Button("Return to ChatGPT  \(HotKeyCenter.shared.spec(for: .returnToChatGPT).label)") {
      Task { await model.returnToChatGPT() }
    }
    .disabled(!model.canTransfer)
    Menu("Switch Project") {
      ForEach(model.projects.filter { $0.archivedAt == nil }) { project in
        Button(project.name) {
          model.switchProject(project.id)
        }
      }
    }
    Button("Recent Tasks") {
      model.openMainWindow(area: "activity")
      Task { await model.loadRecentTasks() }
    }
    Button("Connections") {
      model.openMainWindow(area: "accounts")
    }
    Divider()
    Button("Open ContextBridge") {
      model.openMainWindow(area: "project")
    }
    Button("Settings") { openSettings() }
    Button("Quit") { NSApp.terminate(nil) }
  }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
  let model = ContextModel()
  private var sawWindow = false
  private var fallback: NSWindow?
  private var settingsFallback: NSWindow?

  func applicationDidFinishLaunching(_ notification: Notification) {
    NSApp.setActivationPolicy(.accessory)
    NSApp.servicesProvider = self
    NSUpdateDynamicServices()
    HotKeyCenter.shared.install(model: model)
    TransferFeedback.prepare()
    model.detectPermissions()
    model.observeProviderLaunches()
    NotificationCenter.default.addObserver(
      forName: .contextBridgeSettings,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      Task { @MainActor in
        self?.revealSettingsWindow()
      }
    }
    Task {
      await model.refresh()
      if model.accessibility != "trusted" || model.selectedProjectId == nil {
        revealMainWindow()
      }
    }
  }

  func revealMainWindow() {
    NSApp.activate(ignoringOtherApps: true)
    ensureVisibleWindow()
  }

  func revealSettingsWindow() {
    NSApp.activate(ignoringOtherApps: true)
    if let window = NSApp.windows.first(where: { $0.title == "Settings" }) {
      window.makeKeyAndOrderFront(nil)
      return
    }
    if settingsFallback == nil {
      let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 640, height: 460),
        styleMask: [.titled, .closable, .miniaturizable, .resizable],
        backing: .buffered,
        defer: false
      )
      window.title = "Settings"
      window.contentView = NSHostingView(rootView: ProductSettings().environmentObject(model))
      window.center()
      settingsFallback = window
    }
    settingsFallback?.makeKeyAndOrderFront(nil)
  }

  @objc func sendToCursor(_ pboard: NSPasteboard, userData: String, error: NSErrorPointer) {
    let text = pboard.string(forType: .string)
    Task { @MainActor in
      await model.sendToCursor(explicit: text)
    }
  }

  @objc func sendToChatGPT(_ pboard: NSPasteboard, userData: String, error: NSErrorPointer) {
    let text = pboard.string(forType: .string)
    Task { @MainActor in
      await model.sendToChatGPT(explicit: text)
    }
  }

  @objc func saveToProjectMemory(_ pboard: NSPasteboard, userData: String, error: NSErrorPointer) {
    let text = pboard.string(forType: .string)
    Task { @MainActor in
      await model.saveSelectionToMemory(explicit: text)
    }
  }

  @objc func returnToChatGPT(_ pboard: NSPasteboard, userData: String, error: NSErrorPointer) {
    Task { @MainActor in
      await model.returnToChatGPT()
    }
  }

  func applicationDidBecomeActive(_ notification: Notification) {
    Task { @MainActor in
      model.refreshAccessibilityTrust()
      model.refreshAccountSessions()
    }
  }

  func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
    false
  }

  private func showWindows() {
    NSApp.activate(ignoringOtherApps: true)
    for window in NSApp.windows where window.canBecomeMain {
      window.makeKeyAndOrderFront(nil)
      sawWindow = true
    }
  }

  private func ensureVisibleWindow() {
    showWindows()
    if NSApp.windows.contains(where: { $0.isVisible && $0.canBecomeMain }) {
      return
    }
    if fallback == nil {
      let window = NSWindow(
        contentRect: NSRect(x: 0, y: 0, width: 1100, height: 720),
        styleMask: [.titled, .closable, .miniaturizable, .resizable],
        backing: .buffered,
        defer: false
      )
      window.title = "ContextBridge"
      window.contentView = NSHostingView(rootView: TransferRoot().environmentObject(model))
      window.setContentSize(NSSize(width: 920, height: 620))
      window.center()
      fallback = window
    }
    fallback?.makeKeyAndOrderFront(nil)
    NSApp.activate(ignoringOtherApps: true)
    sawWindow = true
  }
}

extension Notification.Name {
  static let contextBridgeReveal = Notification.Name("contextbridge.reveal")
  static let contextBridgeSettings = Notification.Name("contextbridge.settings")
}

@MainActor
final class ContextModel: ObservableObject {
  @Published var projects: [ProjectRow] = []
  @Published var selectedProjectId: String?
  @Published var messages: [MemoryRow] = []
  @Published var drafts: [MemoryRow] = []
  @Published var contextPreview = ""
  @Published var selectedMessageIds: Set<String> = []
  @Published var projectQuery = ""
  @Published var integrationStatus: [String: [IntegrationLine]] = [:]
  @Published var sessions: [SessionRow] = []
  @Published var adapters: [AdapterRow] = []
  @Published var clientStatus: [String: ClientIntegrationRow] = [:]
  @Published var diagnostics = "Core has not been checked."
  @Published var coreUp = false
  @Published var accessibility = "unverified"
  @Published var accountSessions: [String: AccountSessionRecord] = [:]
  @Published var notice = ""
  private var providerLaunchObserver: NSObjectProtocol?
  private var sessionRefreshInFlight = false
  @Published var preview = ""
  @Published var findings = ""

  var canCopyApprovedText: Bool {
    !preview.isEmpty && activeSessionId != nil
  }
  @Published var sourceClient = "chatgpt"
  @Published var targetClient = "cursor"
  @Published var role = "user"
  @Published var captureText = ""
  @Published var filterClient = ""
  @Published var query = ""
  @Published var coreDetail = "Core has not been checked."
  @Published var conversations: [ConversationRow] = []
  @Published var bindings: [BindingRow] = []
  @Published var workspaces: [WorkspaceRow] = []
  @Published var showConnectApplications = false
  @Published var chatgptProjectDraft = ""
  @Published var chatgptLinkDraft = ""
  @Published var cursorFolderDraft = ""
  @Published var allowNativeRestore = false
  private var didRestoreNativeOnLaunch = false
  @Published var selectedConversationId = ""
  @Published var selectedSessionId: String?
  @Published var bindingLabel = ""
  @Published var bindingRef = ""
  @Published var chatLinks: [String: String] = [:]
  @Published var captureEnabled = false
  @Published var capturePolicy = "automatic_draft"
  @Published var capturePolicyReady = false
  @Published var workspace = WorkspaceStore.load()
  @Published var showManage = false
  @Published var manageSection = "Work"
  @Published var showWorkspaceExperiment = false
  @Published var showRecentTasks = false
  @Published var productArea = "project"
  @Published var showOnboarding = false
  @Published var showCreateProject = false
  @Published var showRenameProject = false
  @Published var showAdvancedManage = false
  @Published var showArchivedProjects = false
  @Published var projectDraftName = ""
  @Published var recovery: RecoveryItem?
  @Published var recentTasks: [HandoffRow] = []
  @Published var observedWebURLs: [String: String] = [:]
  @Published var observedConversationIds: [String: String] = [:]
  @Published var memoryActivity = ""
  var capturedTurnKeys: Set<String> = []
  var knownDraftIds: Set<String> = []
  var knownApprovedIds: Set<String> = []
  private var activeSessionId: String?
  private var ownedCore: Process?
  private var permissionRequested = false
  @Published var syncActivity: [String: [LocalActivity]] = [:]
  @Published var accessErrors: [String: String] = [:]

  func refreshAccess(_ id: String) async {
    var errors: [String] = []
    do {
      let grants = try await api.grants()
      guard !Task.isCancelled, selectedProjectId == id else { return }
      localGrants = grants
    } catch { errors.append("access") }
    do {
      let sharing = try await api.sharing(id)
      guard !Task.isCancelled, selectedProjectId == id else { return }
      sharingByProject[id] = sharing.autoShare
    } catch { errors.append("sharing mode") }
    do {
      let activity = try await api.activity(id)
      guard !Task.isCancelled, selectedProjectId == id else { return }
      syncActivity[id] = activity
    } catch { errors.append("activity") }
    guard !Task.isCancelled, selectedProjectId == id else { return }
    accessErrors[id] = errors.isEmpty ? nil : "Could not refresh " + errors.joined(separator: ", ")
  }

  @Published var sharingByProject: [String: Bool] = [:]
  @Published var localGrants: [LocalGrant]?
  let api = CoreAPI()
  private let lastProjectKey = "contextbridge.lastProjectId"
  private let lastTargetKey = "contextbridge.lastTargetClient"
  private let onboardingKey = "contextbridge.onboardingCompleted"

  var canTransfer: Bool {
    selectedProjectId != nil
      && selectedProject?.archivedAt == nil
      && accessibility == "trusted"
      && NativePresence.isInstalled(.chatgpt)
      && NativePresence.isInstalled(.cursor)
  }

  func completeOnboarding() {
    UserDefaults.standard.set(true, forKey: onboardingKey)
    showOnboarding = false
  }

  func prepareOnboarding() {
    if UserDefaults.standard.bool(forKey: onboardingKey) {
      showOnboarding = false
      return
    }
    let ordinary = projects.contains { $0.archivedAt == nil && !ProviderCatalog.isDevelopmentProject($0.name) }
    if ordinary {
      UserDefaults.standard.set(true, forKey: onboardingKey)
      showOnboarding = false
      return
    }
    showOnboarding = projects.filter { $0.archivedAt == nil }.isEmpty
  }

  init() {
    if let saved = UserDefaults.standard.string(forKey: lastTargetKey),
       WorkspaceLayout.knownApps.contains(saved) {
      targetClient = saved
    }
  }

  var selectedProject: ProjectRow? {
    projects.first { $0.id == selectedProjectId }
  }

  var canAutoShare: Bool {
    guard let id = selectedProjectId, sharingByProject[id] == true else { return false }
    return localGrants?.contains { $0.clientId == targetClient && $0.projectIds.contains(id) } == true
  }

  var authorizationSummary: String {
    if canAutoShare { return "Connected and authorized to read approved memory by project ID. No session needed." }
    let title = appTitleFor(targetClient)
    if let active = sessions.first(where: { $0.status == "active" && $0.targetClientId == targetClient }) {
      if selectionMatches(active) {
        return "\(title) is authorized to read the selected memory until this session ends."
      }
      return "\(title) has an active session for a different memory selection. Continue will close that session and authorize the current selection."
    }
    if sessions.contains(where: { $0.targetClientId == targetClient && ($0.status == "revoked" || $0.status == "expired" || $0.status == "closed") }) {
      return "\(title) is not authorized. The previous session ended."
    }
    return "\(title) is not authorized yet. Select approved memory, then authorize it."
  }

  var switchingSummary: String {
    let others = sessions
      .filter { $0.status == "active" && $0.targetClientId != targetClient }
      .compactMap { $0.targetClientId }
      .map(appTitleFor)
    let retained = others.isEmpty
      ? "No other application currently has an active session."
      : "\(others.joined(separator: " and ")) still \(others.count == 1 ? "has" : "have") a separate active session."
    return "Switching applications keeps this project selected. It does not give the new application another application's session. \(retained)"
  }

  private func selectionMatches(_ session: SessionRow) -> Bool {
    Set(session.messageIds ?? []) == selectedMessageIds
  }

  var visibleProjects: [ProjectRow] {
    let source = showArchivedProjects ? projects : projects.filter { $0.archivedAt == nil }
    let needle = projectQuery.trimmingCharacters(in: .whitespacesAndNewlines)
    if needle.isEmpty { return source }
    return source.filter { $0.name.localizedCaseInsensitiveContains(needle) }
  }

  func openMainWindow(area: String) {
    productArea = area
    showManage = false
    showRecentTasks = false
    NSApp.activate(ignoringOtherApps: true)
    let window = NSApp.windows.first(where: { AppVersion.isMainWindowTitle($0.title) })
      ?? NSApp.windows.first(where: { $0.canBecomeMain && $0.title != "Settings" })
    if let window {
      window.orderFrontRegardless()
      window.makeKeyAndOrderFront(nil)
      for other in NSApp.windows where other.title == "Settings" {
        other.orderBack(nil)
      }
    } else {
      NotificationCenter.default.post(name: .contextBridgeReveal, object: nil)
    }
  }

  func restoreNativeEnvironmentsOnLaunchIfNeeded() {
    guard !didRestoreNativeOnLaunch else { return }
    guard let project = selectedProject, project.archivedAt == nil else { return }
    didRestoreNativeOnLaunch = true
    let conversation = linkedBinding("chatgpt")
    let hasAssociation = cursorFolderPath() != nil
      || chatgptProjectName() != nil
      || (conversation?.externalRef != nil && conversation?.staleAt == nil)
    guard hasAssociation else { return }
    restoreNativeEnvironments()
  }

  func switchProject(_ id: String) {
    selectedProjectId = id
    productArea = "project"
    let mainVisible = NSApp.windows.contains { AppVersion.isMainWindowTitle($0.title) && $0.isVisible }
    Task {
      try? await loadProject(id)
      await loadRecentTasks()
      if allowNativeRestore && !mainVisible {
        restoreNativeEnvironments()
      }
      refreshAccountSessions()
    }
    if let name = projects.first(where: { $0.id == id })?.name {
      report("Current project: \(name).")
    }
  }

  func refresh() async {
    coreDetail = await ensureCore()
    do {
      coreUp = try await api.health()
      diagnostics = coreUp
        ? "\(AppVersion.display). Core is listening on 127.0.0.1."
        : "\(AppVersion.display). Core did not answer."
      accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
      if coreUp {
        projects = try await api.projects()
        if selectedProjectId == nil {
          let saved = UserDefaults.standard.string(forKey: lastProjectKey)
          if let saved, projects.contains(where: { $0.id == saved && $0.archivedAt == nil }) {
            selectedProjectId = saved
          } else {
            selectedProjectId = projects.first { $0.archivedAt == nil }?.id
          }
        }
        adapters = try await api.adapters()
        let report = try await api.diagnostics()
        clientStatus = Dictionary(uniqueKeysWithValues: report.clients.map { ($0.clientId, $0) })
        if let id = selectedProjectId { try await loadProject(id) }
        allowNativeRestore = true
        restoreNativeEnvironmentsOnLaunchIfNeeded()
        prepareOnboarding()
      }
      await refreshIntegrationStatus()
      refreshAccountSessions()
    } catch {
      coreUp = false
      diagnostics = "\(AppVersion.display). Core is unavailable. \(error.localizedDescription)"
      refreshAccountSessions()
    }
  }

  func detectPermissions() {
    accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
  }

  func accountSession(for provider: String) -> AccountSessionRecord {
    accountSessions[provider] ?? AccountSessionStore.load(provider) ?? ProviderCatalog.placeholderSession(provider)
  }

  func observeProviderLaunches() {
    guard providerLaunchObserver == nil else { return }
    providerLaunchObserver = NSWorkspace.shared.notificationCenter.addObserver(
      forName: NSWorkspace.didLaunchApplicationNotification,
      object: nil,
      queue: .main
    ) { [weak self] notification in
      let bundle = (notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)?.bundleIdentifier
      let watched: Set<String> = [
        "com.openai.codex",
        "com.openai.chat",
        "com.todesktop.230313mzl4w4u92",
        "com.anthropic.claudefordesktop",
      ]
      guard let bundle, watched.contains(bundle) else { return }
      Task { @MainActor in
        self?.refreshAccountSessions()
      }
    }
  }

  func refreshAccountSessions() {
    guard !sessionRefreshInFlight else { return }
    sessionRefreshInFlight = true
    let trusted = AXIsProcessTrusted()
    accessibility = trusted ? "trusted" : "permission_required"
    Task.detached(priority: .utility) {
      let records = AccountSessionInspector.inspectAll(accessibilityTrusted: trusted)
      await MainActor.run {
        self.accountSessions = records
        self.sessionRefreshInFlight = false
      }
    }
  }

  func verifyConnection(_ provider: ProviderId) async {
    await refresh()
    detectPermissions()
    let trusted = AXIsProcessTrusted()
    let record = await Task.detached(priority: .userInitiated) {
      AccountSessionInspector.inspect(provider: provider.rawValue, accessibilityTrusted: trusted)
    }.value
    AccountSessionStore.save(record)
    accountSessions[provider.rawValue] = record
    let card = connectionCard(for: provider)
    notice = [
      "\(card.displayName) verification.",
      "Application: \(card.application).",
      "Account session: \(card.accountSession).",
      "Native control: \(card.nativeControl).",
      "Workspace: \(card.workspace).",
      "Local MCP: \(card.localMcp).",
      "MCP tool execution: \(card.mcpToolExecution).",
      "Shared memory: \(card.sharedMemory).",
      "AI functionality: \(card.aiFunctionality).",
      "A running application is not a signed-in account.",
    ].joined(separator: " ")
  }

  private func connectionCard(for provider: ProviderId) -> ProviderAccountCard {
    let cursor = clientStatus["cursor"]
    let claude = clientStatus["claude-desktop"]
    let folder = cursorFolderPath()
    let cards = ProviderCatalog.cards(
      ProviderConnectionInput(
        accessibilityTrusted: accessibility == "trusted",
        chatgptInstalled: NativePresence.isInstalled(.chatgpt),
        chatgptRunning: NativePresence.isRunning(.chatgpt),
        cursorInstalled: NativePresence.isInstalled(.cursor),
        cursorRunning: NativePresence.isRunning(.cursor),
        claudeInstalled: ProviderCatalog.claudeInstalled(),
        claudeRunning: ProviderCatalog.claudeRunning(),
        chatgptSession: accountSession(for: "chatgpt"),
        cursorSession: accountSession(for: "cursor"),
        claudeSession: accountSession(for: "claude"),
        grokSession: accountSession(for: "grok"),
        cursorHandshakeRecorded: cursor?.handshakeAt != nil,
        cursorToolsDiscovered: cursor?.toolsDiscovered == true,
        cursorToolExecuted: cursor?.lastToolName != nil,
        cursorRetrievalRecorded: cursor?.retrievalRecorded == true,
        claudeHandshakeRecorded: claude?.handshakeAt != nil,
        claudeToolsDiscovered: claude?.toolsDiscovered == true,
        claudeToolExecuted: claude?.lastToolName != nil,
        claudeRetrievalRecorded: claude?.retrievalRecorded == true,
        chatgptNameStored: chatgptProjectName() != nil,
        cursorFolderStored: folder != nil,
        cursorFolderPresent: folder.map { FileManager.default.fileExists(atPath: $0) } ?? false,
        chatgptConversationLinked: linkedBinding("chatgpt") != nil
      )
    )
    return cards.first { $0.provider == provider } ?? cards[0]
  }

  func loadRecentTasks() async {
    guard let projectId = selectedProjectId else {
      recentTasks = []
      return
    }
    recentTasks = (try? await api.handoffs(projectId: projectId)) ?? []
  }

  func cancelTask(_ id: String) async {
    await perform {
      _ = try await self.api.cancelHandoff(handoffId: id)
      await self.loadRecentTasks()
      self.report("Cancelled the task. Existing conversation text was left unchanged.")
    }
  }

  func ensureCore() async -> String {
    let probe = await api.probe()
    if probe == .healthy {
      if await api.compatible() {
        if ownedCore?.isRunning == true {
          return "This app started the Core. Quit the app to stop only that process. The development CLI is unchanged."
        }
        return "Using the Core already listening on 127.0.0.1. This app did not start it."
      }
      if ownedCore?.isRunning == true {
        stopOwnedCore()
      } else if stopBundledCoreIfRunning() {
        // The previous copy of this app left its bundled Core running.
      } else {
        return "The Core already listening on 127.0.0.1 is older than this app. Stop that process, then press Recheck Core. ContextBridge will not use an incompatible Core."
      }
    }
    if ownedCore?.isRunning == true {
      if await waitForHealth() {
        return "This app started the Core. Quit the app to stop only that process."
      }
      return "This app started a Core process, and it is not answering. Press Recheck Core. If it still fails, quit and reopen the app."
    }
    if probe == .other {
      if let pid = recordedPid(), processAlive(pid) {
        return "A Core process is recorded (pid \(pid)) and port 47321 is open, but health failed. This app will not stop or replace it. Press Recheck Core after that process recovers, or stop it yourself if you started it."
      }
      return "Port 47321 is open, but it is not a ContextBridge health response. This app did not start another process."
    }
    let started = startOwnedCore()
    guard ownedCore != nil else { return started }
    if await waitForHealth() {
      return "This app started the Core. Quit the app to stop only that process. The development CLI is unchanged."
    }
    return "This app started the Core, but health did not arrive. Press Recheck Core. If the port stays closed, quit and reopen the app. A recorded pid with a closed port is treated as stale and is not left in place."
  }

  private func waitForHealth() async -> Bool {
    for _ in 0..<20 {
      if (try? await api.health()) == true, await api.compatible() { return true }
      try? await Task.sleep(nanoseconds: 150_000_000)
    }
    return false
  }

  func stopOwnedCore() {
    guard let process = ownedCore, process.isRunning else { return }
    process.terminate()
    ownedCore = nil
  }

  func recheckAccessibility(prompt: Bool) {
    if prompt {
      if permissionRequested {
        notice = "Permission was already requested during this launch. Turn it on in System Settings, then recheck."
        accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
        return
      }
      permissionRequested = true
      let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
      let options = [key: true] as CFDictionary
      _ = AXIsProcessTrustedWithOptions(options)
    }
    accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
    notice = accessibility == "trusted"
      ? "Accessibility is trusted for this app. Conversation capture from the window tree is still unverified."
      : "Accessibility is not trusted. Clipboard import still works."
  }

  func openAccessibilitySettings() {
    let candidates = [
      "x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_Accessibility",
      "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
    ]
    for raw in candidates {
      if let url = URL(string: raw), NSWorkspace.shared.open(url) {
        notice = "System Settings was opened. Enable ContextBridge, then press Recheck. The app does not change the setting itself."
        return
      }
    }
    notice = "Open System Settings → Privacy & Security → Accessibility, enable ContextBridge, then press Recheck."
  }

  func loadProject(_ id: String) async throws {
    selectedProjectId = id
    UserDefaults.standard.set(id, forKey: lastProjectKey)
    messages = try await api.memory(projectId: id, clientId: filterClient, query: query, status: "approved")
    drafts = try await api.memory(projectId: id, clientId: filterClient, query: query, status: "draft")
    sessions = try await api.sessions(projectId: id)
    conversations = try await api.conversations(projectId: id)
    bindings = try await api.bindings(projectId: id)
    workspaces = try await api.workspaces(projectId: id)
    capturePolicyReady = false
    capturePolicy = (try? await api.capturePolicy(projectId: id).policy) ?? "automatic_draft"
    capturePolicyReady = true
    await loadRecentTasks()
    let approved = Set(messages.map(\.id))
    knownApprovedIds.formUnion(approved)
    knownDraftIds.formUnion(drafts.map(\.id))
    selectedMessageIds = selectedMessageIds.intersection(approved)
    if selectedMessageIds.isEmpty { selectedMessageIds = approved }
    restoreLinkedWebConversations()
    if let active = sessions.first(where: { $0.status == "active" && $0.targetClientId == targetClient }) {
      activeSessionId = active.id
      selectedSessionId = active.id
      await loadPreview(for: active.id)
    } else {
      preview = ""
    }
  }

  func createProject(name: String, cursorFolder: String? = nil) async {
    await perform {
      let project = try await self.api.createProject(name: name)
      self.selectedProjectId = project.id
      if let folder = cursorFolder?.trimmingCharacters(in: .whitespacesAndNewlines), !folder.isEmpty {
        guard NativeOrchestration.existingDirectory(folder) else {
          self.notice = "Created \(project.name). Choose an existing Cursor folder. A ContextBridge project is not a Cursor workspace."
          try await self.loadProject(project.id)
          self.projects = try await self.api.projects()
          self.prepareConnectSheet()
          return
        }
        _ = try await self.api.replaceWorkspace(
          projectId: project.id,
          clientId: "cursor",
          externalRef: folder,
          title: NativeOrchestration.folderTitle(folder)
        )
      }
      try await self.loadProject(project.id)
      self.projects = try await self.api.projects()
      self.prepareConnectSheet()
      self.chatgptProjectDraft = project.name
      self.notice = NativeOrchestration.beginChatGPTProjectCreate(named: project.name)
    }
  }

  func renameSelected(name: String) async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.rename(id: id, name: name)
      self.projects = try await self.api.projects()
      self.notice = "Renamed the project."
    }
  }

  func archiveSelected() async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.archive(id: id)
      self.projects = try await self.api.projects()
      if self.selectedProjectId == id {
        self.selectedProjectId = self.projects.first { $0.archivedAt == nil }?.id
      }
      self.notice = "Archived the project."
    }
  }

  func restoreSelected() async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.restore(id: id)
      self.projects = try await self.api.projects()
      try await self.loadProject(id)
      self.notice = "Restored the project."
    }
  }

  func approveDraft(_ id: String) async {
    await perform {
      _ = try await self.api.approve(messageId: id)
      if let projectId = self.selectedProjectId { try await self.loadProject(projectId) }
      self.notice = "Approved. The original text is unchanged. It is not shared until you activate a session."
    }
  }

  func deleteMemory(_ id: String) async {
    await perform {
      _ = try await self.api.deleteMemory(messageId: id)
      if let projectId = self.selectedProjectId { try await self.loadProject(projectId) }
      self.notice = "Deleted the memory record. Packet messages cannot be deleted from this view."
    }
  }

  func saveCapturePolicy(_ policy: String) async {
    guard let id = selectedProjectId else { return }
    guard policy == "manual" || policy == "automatic_draft" else { return }
    await perform {
      let saved = try await self.api.setCapturePolicy(projectId: id, policy: policy)
      self.capturePolicy = saved.policy
      self.notice = saved.policy == "manual"
        ? "This project uses manual capture. Application drafts stay off."
        : "This project can store application drafts. Approval is still required before sharing."
    }
  }

  func previewProjectContext() async {
    guard let id = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    await perform {
      let preview = try await self.api.contextPreview(projectId: id, query: self.query)
      self.contextPreview = preview.text
      self.notice = "Preview is untrusted project data. It was not delivered to another application."
    }
  }

  func importClipboard() async {
    guard let id = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    let text = NSPasteboard.general.string(forType: .string) ?? captureText
    guard !text.isEmpty else {
      notice = "The clipboard is empty. Paste text into the box, or copy text first."
      return
    }
    captureText = text
    await saveCapture(projectId: id, text: text, method: "clipboard", confirm: true)
  }

  func saveTypedDraft() async {
    guard let id = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    let text = captureText.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !text.isEmpty else {
      notice = "Type or paste text into the box first."
      return
    }
    await saveCapture(projectId: id, text: text, method: "manual", confirm: false)
  }

  private func saveCapture(projectId: String, text: String, method: String, confirm: Bool) async {
    let existingIds = Set(messages.map(\.id) + drafts.map(\.id))
    await perform {
      let saved = try await self.api.capture(
        projectId: projectId,
        clientId: self.sourceClient,
        role: self.role,
        text: text,
        conversationId: self.selectedConversationId,
        captureMethod: method,
        confirm: confirm
      )
      try await self.loadProject(projectId)
      if existingIds.contains(saved.id) {
        self.notice = "That text is already stored. The original record was left unchanged."
        return
      }
      if confirm {
        self.notice = "Saved \(saved.role) text from \(saved.sourceClient). It was not sent anywhere."
      } else {
        self.notice = "Saved \(saved.role) text from \(saved.sourceClient) as a draft. It is not shared until you approve it."
      }
    }
  }

  func reviewAndActivate() async {
    guard let id = selectedProjectId else { return }
    if selectedMessageIds.isEmpty {
      selectedMessageIds = Set(messages.map(\.id))
    }
    let ids = Array(selectedMessageIds)
    if let existing = sessions.first(where: { $0.status == "active" && $0.targetClientId == targetClient }),
       selectionMatches(existing) {
      activeSessionId = existing.id
      selectedSessionId = existing.id
      if let preview = try? await api.preview(sessionId: existing.id) {
        self.preview = preview.delivery
      }
      notice = retrievalNotice(for: existing)
      return
    }
    await perform {
      if let existing = self.sessions.first(where: { $0.status == "active" && $0.targetClientId == self.targetClient }),
         !self.selectionMatches(existing) {
        _ = try await self.api.close(sessionId: existing.id)
      }
      let session = try await self.api.createSession(projectId: id)
      _ = try await self.api.selectClient(sessionId: session.id, clientId: self.targetClient)
      let reviewed = try await self.api.review(sessionId: session.id, messageIds: ids)
      self.preview = reviewed.preview.delivery
      self.findings = reviewed.preview.findings.isEmpty
        ? "No scanner findings. A clean scan is not a guarantee."
        : reviewed.preview.findings.map(\.category).joined(separator: ", ")
      if !reviewed.preview.findings.isEmpty {
        self.notice = "Privacy findings need acknowledgement before activation."
        self.activeSessionId = session.id
        return
      }
      _ = try await self.api.activate(sessionId: session.id)
      self.activeSessionId = session.id
      self.selectedSessionId = session.id
      self.sessions = try await self.api.sessions(projectId: id)
      self.notice = "Memory is authorized for \(appTitleFor(self.targetClient)). Retrieval is recorded only after that application calls a ContextBridge tool. Nothing was submitted."
    }
  }

  func selectActiveSessionForTarget() {
    UserDefaults.standard.set(targetClient, forKey: lastTargetKey)
    if let active = sessions.first(where: { $0.status == "active" && $0.targetClientId == targetClient }) {
      activeSessionId = active.id
      selectedSessionId = active.id
      notice = retrievalNotice(for: active)
      Task { await loadPreview(for: active.id) }
    } else {
      activeSessionId = nil
      preview = ""
      notice = ""
    }
  }

  func loadPreview(for sessionId: String) async {
    do {
      let loaded = try await api.preview(sessionId: sessionId)
      preview = loaded.delivery
    } catch {
      preview = ""
      notice = "The approved text could not be loaded. \(error.localizedDescription)"
    }
  }

  func continueWorking() async {
    guard selectedProjectId != nil else {
      notice = "Select a project first."
      return
    }
    if canAutoShare, let app = desktopChatApps.first(where: { $0.id == targetClient }) {
      openChat(app)
      notice = "Auto-share is enabled. Ask the app to recall this project by name or ID."
      return
    }
    selectActiveSessionForTarget()
    await reviewAndActivate()
    guard let sessionId = activeSessionId,
          sessions.contains(where: { $0.id == sessionId && $0.status == "active" }) else { return }
    if let app = desktopChatApps.first(where: { $0.id == targetClient }) {
      openChat(app)
    }
    if preview.isEmpty {
      notice = "Session active. The application can save the first memory."
      return
    }
    let copied = await copyPreview()
    if let id = selectedProjectId { try? await loadProject(id) }
    let title = appTitleFor(targetClient)
    if copied {
      notice = "Copied for \(title). It was not inserted, and Send was not pressed. Retrieval is recorded only if \(title) calls a ContextBridge tool."
    } else if let session = sessions.first(where: { $0.id == sessionId }) {
      notice = retrievalNotice(for: session)
    }
  }

  func retrievalNotice(for session: SessionRow) -> String {
    let title = appTitleFor(session.targetClientId ?? targetClient)
    if session.retrievalRecorded == true {
      return "\(title) retrieved the authorized memory. That record does not mean a message was submitted."
    }
    return "\(title) is authorized to read the selected memory. Retrieval is not recorded yet. After Continue, ask \(title) to continue this project. Nothing was submitted."
  }

  func acknowledgeAndActivate() async {
    guard let id = selectedProjectId, let sessionId = activeSessionId else { return }
    let ids = Array(selectedMessageIds)
    await perform {
      let reviewed = try await self.api.review(sessionId: sessionId, messageIds: ids, acknowledge: true)
      self.preview = reviewed.preview.delivery
      _ = try await self.api.activate(sessionId: sessionId)
      self.sessions = try await self.api.sessions(projectId: id)
      self.notice = "Findings were acknowledged and the session is active."
    }
  }

  @discardableResult
  func copyPreview() async -> Bool {
    guard !preview.isEmpty else {
      notice = "There is no preview to copy."
      return false
    }
    guard let sessionId = activeSessionId else {
      notice = "Activate a session before copying. Nothing was placed on the clipboard."
      return false
    }
    var copied = false
    await perform {
      let delivery = try await self.api.recordDelivery(sessionId: sessionId, destinationClientId: self.targetClient)
      guard delivery.state == "copied" else {
        self.notice = "The Core did not record a copy. Nothing was placed on the clipboard."
        return
      }
      NSPasteboard.general.clearContents()
      NSPasteboard.general.setString(self.preview, forType: .string)
      self.notice = "Copied for \(appTitleFor(self.targetClient)). It was not inserted, and Send was not pressed."
      copied = true
    }
    return copied
  }

  func closeSession() async {
    await endSession(revoke: false)
  }

  func revokeSession() async {
    await endSession(revoke: true)
  }

  func saveBinding() async {
    guard let id = selectedProjectId else {
      notice = "Select a project first."
      return
    }
    let label = bindingLabel.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !label.isEmpty else {
      notice = "A binding needs a label you choose. A window title is not used."
      return
    }
    await perform {
      _ = try await self.api.createBinding(
        projectId: id,
        clientId: self.targetClient,
        label: label,
        externalRef: self.bindingRef
      )
      self.bindingLabel = ""
      self.bindingRef = ""
      try await self.loadProject(id)
      self.notice = "Binding saved as unverified. Confirm it before session capture can use it."
    }
  }

  func confirmBinding(_ bindingId: String) async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.confirmBinding(bindingId)
      try await self.loadProject(id)
      self.notice = "Binding confirmed by you. This does not read the other application."
    }
  }

  func markBindingStale(_ bindingId: String) async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.markBindingStale(bindingId)
      try await self.loadProject(id)
      self.notice = "The conversation link is marked stale. Reopen and capture are refused until the link is replaced."
    }
  }

  func createOrConnect(_ app: DesktopChatApp) {
    if linkedBinding(app.id) != nil {
      notice = "A \(app.title) chat is already linked. A second chat was not opened."
      return
    }
    let name = selectedProject?.name ?? "this project"
    switch app.id {
    case "chatgpt":
      openExternal("codex://threads/new")
      notice = "ChatGPT.app was asked to open a new local chat. Name it \(name) with Cmd+Option+R, then press Cmd+Option+L and paste the link. No message was typed or sent."
    case "cursor":
      openApplication(app)
      notice = "Cursor is open. Create a chat and name it \(name) yourself. Cursor publishes no link that creates, names, or reopens one agent chat, so nothing was bound."
    case "grok":
      openWorkspaceApp(app)
      notice = "Grok chat was opened at grok.com. Grok Bot was not opened. Nothing was typed or sent."
    case "claude-desktop":
      openExternal("claude://claude.ai/new")
      notice = "Claude Desktop was asked to open a new chat. It has no title parameter, so name it \(name) yourself and paste the chat URL. No prompt was filled and nothing was sent."
    default:
      openApplication(app)
      notice = "\(app.title) was opened. This application has no conversation link, so nothing was bound."
    }
  }

  func pasteChatLink(_ app: DesktopChatApp) {
    let text = NSPasteboard.general.string(forType: .string)?
      .trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    var links = chatLinks
    links[app.id] = text
    chatLinks = links
    notice = text.isEmpty
      ? "The clipboard has no chat link."
      : "Pasted the clipboard text. Save it only if it is the chat link for this application."
  }

  func connectChatLink(_ app: DesktopChatApp) async {
    guard app.canBind else { return }
    guard let project = selectedProject else {
      notice = "Select a project first."
      return
    }
    if linkedBinding(app.id) != nil {
      notice = "A \(app.title) chat is already linked. A second link was not saved."
      return
    }
    guard let external = conversationRef(app.id, from: chatLinks[app.id] ?? "") else {
      notice = app.id == "claude-desktop"
        ? "Paste the Claude chat URL. It contains /chat/ and the conversation id. ContextBridge does not invent one."
        : "Paste the link ChatGPT copies with Cmd+Option+L. It starts with codex://threads/ and is not an id typed by ContextBridge."
      return
    }
    await perform {
      let created = try await self.api.createBinding(
        projectId: project.id,
        clientId: app.id,
        label: project.name,
        externalRef: external
      )
      _ = try await self.api.confirmBinding(created.id)
      var links = self.chatLinks
      links[app.id] = ""
      self.chatLinks = links
      try await self.loadProject(project.id)
      self.notice = "Saved the pasted \(app.title) link. The sidebar title was not read."
    }
  }

  func openChat(_ app: DesktopChatApp) {
    switch app.id {
    case "chatgpt":
      guard let binding = linkedBinding(app.id), let thread = binding.externalRef else {
        openApplication(app)
        notice = "ChatGPT is open. No chat link is saved, so a previous conversation was not reopened. Copy approved text if MCP is unavailable."
        return
      }
      if binding.staleAt != nil {
        openApplication(app)
        notice = "The ChatGPT link is marked stale. Paste a current chat link before reopening. A deep-link command is not proof that the chat opened."
        return
      }
      openExternal("codex://threads/\(thread)")
      notice = "Asked ChatGPT.app to reopen the linked chat. That does not show whether the sidebar title matches the project."
    case "claude-desktop":
      guard let binding = linkedBinding(app.id), let thread = binding.externalRef else {
        openApplication(app)
        notice = "Claude Desktop is open. No chat link is saved, so a previous conversation was not reopened."
        return
      }
      if binding.staleAt != nil {
        openApplication(app)
        notice = "The Claude Desktop link is marked stale. Paste a current chat link before reopening. A deep-link command is not proof that the chat opened."
        return
      }
      openExternal("claude://claude.ai/chat/\(thread)")
      notice = "Asked Claude Desktop to reopen the linked chat. An invalid id opens recent chats instead, and the sidebar title was not read."
    default:
      openWorkspaceApp(app)
      if app.id == "cursor" {
        let name = selectedProject?.name ?? "this project"
        notice = "Cursor is open. Create a chat and name it \(name) yourself. Nothing was bound."
      }
      if app.id == "grok" {
        notice = "Grok chat was opened at grok.com. Grok Bot was not opened. Nothing was typed or sent."
      }
    }
  }

  func linkedBinding(_ clientId: String) -> BindingRow? {
    bindings.first { $0.clientId == clientId && ($0.externalRef?.isEmpty == false) }
  }

  func conversationRef(_ clientId: String, from raw: String) -> String? {
    ConversationIdentityParser.parse(clientId: clientId, raw: raw)?.conversationId
  }

  private func chatgptThreadId(from raw: String) -> String? {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let url = URL(string: trimmed), url.scheme == "codex", url.host == "threads" else { return nil }
    let thread = url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    if thread.isEmpty || thread == "new" || thread.contains("/") { return nil }
    return thread
  }

  private func claudeConversationId(from raw: String) -> String? {
    let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
    guard let url = URL(string: trimmed) else { return nil }
    let host = url.host?.lowercased()
    let scheme = url.scheme?.lowercased()
    let allowed = (scheme == "claude" && host == "claude.ai") || (scheme == "https" && host == "claude.ai")
    guard allowed else { return nil }
    let parts = url.path.split(separator: "/").map(String.init)
    guard parts.count == 2, parts[0] == "chat", isConversationUuid(parts[1]) else { return nil }
    return parts[1].lowercased()
  }

  private func isConversationUuid(_ value: String) -> Bool {
    let parts = value.split(separator: "-").map(String.init)
    let lengths = [8, 4, 4, 4, 12]
    guard parts.count == lengths.count else { return false }
    for (part, length) in zip(parts, lengths) {
      if part.count != length || part.contains(where: { !$0.isHexDigit }) { return false }
    }
    return true
  }

  func openWorkspaceApp(_ app: DesktopChatApp) {
    if app.id == "chatgpt" || app.id == "grok" {
      notice = "\(app.title) is already in its official web panel. Grok Bot is not used."
      return
    }
    openApplication(app)
  }

  private func openApplication(_ app: DesktopChatApp) {
    guard !app.bundlePath.isEmpty else { return }
    NSWorkspace.shared.open(URL(fileURLWithPath: app.bundlePath))
  }

  func openExternal(_ raw: String) {
    guard let url = URL(string: raw) else {
      notice = "The chat link could not be opened."
      return
    }
    NSWorkspace.shared.open(url)
  }

  func removeBinding(_ bindingId: String) async {
    guard let id = selectedProjectId else { return }
    await perform {
      _ = try await self.api.removeBinding(bindingId)
      try await self.loadProject(id)
      self.notice = "Binding removed. New captures will not use it."
    }
  }

  func setCapture(_ enabled: Bool) async {
    guard let sessionId = activeSessionId ?? selectedSessionId else {
      notice = "Activate or select a session first. Capture was not enabled."
      captureEnabled = false
      return
    }
    await perform {
      _ = try await self.api.setCapture(sessionId: sessionId, enabled: enabled)
      self.captureEnabled = enabled
      self.notice = enabled
        ? "Session capture is permitted for a confirmed binding. This app is not reading application windows."
        : "Session capture is off."
    }
  }

  private func endSession(revoke: Bool) async {
    guard let id = selectedProjectId else { return }
    guard let sessionId = selectedSessionId ?? activeSessionId else {
      notice = "Select a session. The newest row is not closed automatically."
      return
    }
    await perform {
      if revoke {
        _ = try await self.api.revoke(sessionId: sessionId)
        self.notice = "Session revoked. Later retrieval is refused. Text already delivered is unchanged."
      } else {
        _ = try await self.api.close(sessionId: sessionId)
        self.notice = "Session closed. Later retrieval is refused. Text already delivered is unchanged."
      }
      self.sessions = try await self.api.sessions(projectId: id)
      if self.activeSessionId == sessionId {
        self.activeSessionId = nil
        self.preview = ""
      }
      self.captureEnabled = false
    }
  }

  private func startOwnedCore() -> String {
    guard let launch = launchPaths() else {
      return "This bundle has no Core launch file. Run pnpm run build, then apps/macos/build-app.sh."
    }
    let process = Process()
    process.executableURL = URL(fileURLWithPath: launch.node)
    let storage = NSHomeDirectory() + "/.contextbridge"
    process.arguments = [launch.cli, "serve", "--port", "47321", "--storage", storage]
    process.currentDirectoryURL = URL(fileURLWithPath: launch.cli).deletingLastPathComponent()
    process.standardOutput = FileHandle.nullDevice
    let log = URL(fileURLWithPath: storage).appending(path: "core-stderr.log")
    FileManager.default.createFile(atPath: log.path, contents: nil, attributes: [.posixPermissions: 0o600])
    process.standardError = try? FileHandle(forWritingTo: log)
    do {
      try process.run()
      ownedCore = process
      return "This app started the Core. Quit the app to stop only that process. The development CLI is unchanged."
    } catch {
      return "The Core did not start. \(error.localizedDescription)"
    }
  }

  private nonisolated func stopBundledCoreIfRunning() -> Bool {
    guard let runtime = Bundle.main.resourceURL?.appending(path: "runtime/packages/core/dist/cli.js").path else {
      return false
    }
    let listing = HostProbe.run(executable: "/bin/ps", arguments: ["-ax", "-o", "pid=,command="], timeout: 2)
    for line in listing.output.split(whereSeparator: \.isNewline) {
      let trimmed = line.trimmingCharacters(in: .whitespaces)
      guard trimmed.contains(runtime), let pid = Int32(trimmed.split(separator: " ").first ?? "") else { continue }
      kill(pid, SIGTERM)
      return true
    }
    return false
  }

  private func recordedPid() -> Int32? {
    let file = URL(fileURLWithPath: NSHomeDirectory()).appending(path: ".contextbridge/core.pid")
    guard let data = try? Data(contentsOf: file),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let pid = json["pid"] as? Int else { return nil }
    return Int32(pid)
  }

  private func processAlive(_ pid: Int32) -> Bool {
    if kill(pid, 0) == 0 { return true }
    return errno == EPERM
  }

  private func launchPaths() -> (node: String, cli: String)? {
    guard let resource = Bundle.main.url(forResource: "core-launch", withExtension: "txt"),
          let text = try? String(contentsOf: resource, encoding: .utf8),
          let runtime = Bundle.main.resourceURL?.appending(path: "runtime/packages/core/dist/cli.js") else { return nil }
    let node = text.split(whereSeparator: \.isNewline).map(String.init).first
    guard let node, !node.isEmpty, FileManager.default.fileExists(atPath: runtime.path) else { return nil }
    return (node, runtime.path)
  }

  private func mcpState(for clientId: String) -> String {
    adapters.first { $0.id == clientId }?.capabilities.first { $0.name == "mcp" }?.state ?? "unverified"
  }

  func runningBundles() -> Set<String> {
    Set(NSWorkspace.shared.runningApplications.compactMap(\.bundleIdentifier))
  }

  func statusLines(for app: DesktopChatApp) -> [IntegrationLine] {
    integrationStatus[app.id] ?? [IntegrationLine(label: "Application", value: "checking")]
  }

  private func refreshIntegrationStatus() async {
    let home = NSHomeDirectory()
    let currentDirectory = FileManager.default.currentDirectoryPath
    let roots = projects.compactMap(\.rootPath)
    let snapshot = await Task.detached(priority: .utility) {
      HostProbe.integrationSnapshot(home: home, currentDirectory: currentDirectory, projectRoots: roots)
    }.value
    var values: [String: [IntegrationLine]] = [:]
    for app in desktopChatApps {
      values[app.id] = computeStatusLines(for: app, snapshot: snapshot)
    }
    integrationStatus = values
    if snapshot.processListTimedOut {
      diagnostics = "\(AppVersion.display). Core is listening on 127.0.0.1. Process listing timed out, so MCP process status may be stale."
    }
  }

  private func computeStatusLines(for app: DesktopChatApp, snapshot: HostIntegrationSnapshot) -> [IntegrationLine] {
    let running = runningBundles()
    let detected = app.bundleIds.contains { running.contains($0) }
    var lines = [
      IntegrationLine(label: "Application", value: detected ? "detected" : "not detected"),
    ]
    let core = clientStatus[app.id]
    if app.id == "claude-desktop" {
      lines.append(IntegrationLine(label: "MCP configured", value: snapshot.claudeConfigured ? "yes" : "no"))
      let processRunning = HostProbe.commandContains(snapshot.processList, needle: "claude-desktop-mcp.env")
      lines.append(IntegrationLine(label: "MCP process running", value: processRunning ? "yes" : "no"))
      lines.append(IntegrationLine(label: "MCP handshake completed", value: handshakeLabel(core: core, processRunning: processRunning, logSeen: snapshot.claudeInitialize, logDate: snapshot.claudeLogDate)))
      lines.append(IntegrationLine(label: "Tools discovered", value: toolsLabel(core: core, processRunning: processRunning, logSeen: snapshot.claudeToolsList)))
    } else if app.id == "cursor" {
      lines.append(IntegrationLine(label: "MCP configured", value: snapshot.cursorConfigured ? "yes" : "no"))
      let processRunning = HostProbe.commandContains(snapshot.processList, needle: "cursor-mcp.env")
      lines.append(IntegrationLine(label: "MCP process running", value: processRunning ? "yes" : "no"))
      lines.append(IntegrationLine(label: "MCP handshake completed", value: handshakeLabel(core: core, processRunning: processRunning, logSeen: false, logDate: nil)))
      lines.append(IntegrationLine(label: "Tools discovered", value: toolsLabel(core: core, processRunning: processRunning, logSeen: false)))
    } else {
      lines.append(IntegrationLine(label: "MCP configured", value: "no"))
      lines.append(IntegrationLine(label: "MCP process running", value: "no"))
      lines.append(IntegrationLine(label: "MCP handshake completed", value: "no"))
      lines.append(IntegrationLine(label: "Tools discovered", value: "no"))
    }
    lines.append(IntegrationLine(label: "Credential valid", value: core?.credentialValid == true ? "yes" : "no"))
    lines.append(IntegrationLine(label: "Project authorized", value: core?.projectAuthorized == true ? "yes" : "no"))
    lines.append(IntegrationLine(label: "Context session active", value: core?.activeSession == true ? "yes" : "no"))
    lines.append(IntegrationLine(label: "Memory retrieval verified", value: core?.retrievalRecorded == true ? "recorded" : "not recorded"))
    let bound = linkedBinding(app.id) != nil
    lines.append(IntegrationLine(label: "Conversation", value: bound ? "bound" : "not bound"))
    lines.append(IntegrationLine(label: "Reopen", value: "not verified"))
    return lines
  }

  private func handshakeLabel(core: ClientIntegrationRow?, processRunning: Bool, logSeen: Bool, logDate: String?) -> String {
    if processRunning, core?.handshakeAt != nil { return "recorded while the process is running" }
    if processRunning { return "process running, handshake not recorded" }
    if logSeen, let logDate { return "not current. Last Claude log entry \(logDate)" }
    if core?.handshakeAt != nil { return "recorded earlier, process not running" }
    return "no"
  }

  private func toolsLabel(core: ClientIntegrationRow?, processRunning: Bool, logSeen: Bool) -> String {
    if processRunning, core?.toolsDiscovered == true { return "yes" }
    if processRunning { return "process running, tools not discovered" }
    if logSeen { return "not current. A previous Claude log listed tools" }
    return "no"
  }

  func perform(_ work: () async throws -> Void) async {
    do {
      try await work()
    } catch {
      notice = error.localizedDescription
    }
  }
}

struct ManageView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var projectName = ""

  var body: some View {
    NavigationSplitView {
      List(selection: $model.selectedProjectId) {
        ForEach(model.visibleProjects) { project in
          VStack(alignment: .leading, spacing: 2) {
            Text(project.name)
            if project.archivedAt != nil {
              Text("Archived").font(.caption).foregroundStyle(.secondary)
            }
          }
          .tag(project.id)
        }
      }
      .navigationSplitViewColumnWidth(min: 200, ideal: 240)
      .safeAreaInset(edge: .bottom) {
        VStack(alignment: .leading, spacing: 8) {
          TextField("Search projects", text: $model.projectQuery)
          TextField("Project name", text: $projectName)
          HStack {
            Button("Create") {
              let name = projectName
              projectName = ""
              Task { await model.createProject(name: name) }
            }
            .disabled(projectName.trimmingCharacters(in: .whitespaces).isEmpty)
            Button("Rename") {
              let name = projectName
              Task { await model.renameSelected(name: name) }
            }
          }
          HStack {
            Button("Archive") { Task { await model.archiveSelected() } }
            Button("Restore") { Task { await model.restoreSelected() } }
              .disabled(model.selectedProject?.archivedAt == nil)
          }
        }
        .padding(12)
      }
    } detail: {
      VStack(alignment: .leading, spacing: 0) {
        Picker("Section", selection: $model.manageSection) {
          ForEach(["Work", "Chats", "Memory", "Capture", "Context", "Session", "Apps", "Settings"], id: \.self, content: Text.init)
        }
        .pickerStyle(.segmented)
        .padding(12)
        Group {
          switch model.manageSection {
          case "Work": WorkPane()
          case "Chats": ChatsPane()
          case "Capture": CapturePane()
          case "Context": ContextPane()
          case "Session": SessionPane()
          case "Apps": AppsPane()
          case "Settings": SettingsPane()
          default: MemoryPane()
          }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        if !model.notice.isEmpty {
          Text(model.notice)
            .font(.callout)
            .padding(12)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(.quaternary.opacity(0.4))
        }
      }
    }
    .task { await model.refresh() }
    .onChange(of: model.selectedProjectId) { _, id in
      guard let id else { return }
      Task { try? await model.loadProject(id) }
    }
  }
}

struct WorkPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    let projectName = model.selectedProject?.name ?? "No project selected"
    let app = desktopChatApps.first { $0.id == model.targetClient }
    let appTitle = app?.title ?? "an application"
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        Text(projectName).font(.title2)
        Text("Select a project, choose the application, authorize the memory it may read, then continue in that application.")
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
        Text("Selected application: \(appTitle)")
        Text(conversationSummary(for: model.targetClient))
          .font(.callout)
        Text("Approved memory: \(model.messages.count) record\(model.messages.count == 1 ? "" : "s"). \(model.selectedMessageIds.count) selected.")
          .font(.callout)
        Text(model.authorizationSummary)
          .font(.callout)
        Text(model.switchingSummary)
          .font(.callout)
        Text(retrievalSummary)
          .font(.callout)
        if !model.drafts.isEmpty {
          Text("\(model.drafts.count) draft\(model.drafts.count == 1 ? "" : "s") waiting for approval. A draft is not shared.")
            .font(.callout)
          ForEach(model.drafts) { draft in
            VStack(alignment: .leading, spacing: 4) {
              Text("\(appTitleFor(draft.sourceClient)) · draft")
                .font(.caption)
                .foregroundStyle(.secondary)
              Text(draft.text).textSelection(.enabled)
              Button("Approve") { Task { await model.approveDraft(draft.id) } }
            }
          }
        }
        Text("Approved memory").font(.headline)
        if model.messages.isEmpty {
          Text("No approved memory in this project yet.")
            .foregroundStyle(.secondary)
        } else {
          ForEach(model.messages) { message in
            Toggle(isOn: selection(message.id)) {
              VStack(alignment: .leading, spacing: 2) {
                Text("\(appTitleFor(message.sourceClient)) · \(message.role)")
                  .font(.caption)
                  .foregroundStyle(.secondary)
                Text(message.text)
              }
            }
          }
        }
        HStack {
          Button("Authorize memory") { Task { await model.reviewAndActivate() } }
            .disabled(model.selectedProjectId == nil)
          Button("Continue in \(appTitle)") {
            Task { await model.continueWorking() }
          }
          .disabled(app == nil || model.selectedProjectId == nil)
          Button("Copy approved text") { Task { await model.copyPreview() } }
            .disabled(!model.canCopyApprovedText)
        }
        Text("Continue authorizes the selected memory if needed, copies it, and opens the linked conversation where a link exists. Copied is not inserted, inserted is not submitted, and neither one is retrieval. Cursor has no conversation link, so Continue only brings Cursor forward.")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
      .padding(16)
      .frame(maxWidth: .infinity, alignment: .topLeading)
    }
  }

  private var retrievalSummary: String {
    if let session = model.sessions.first(where: { $0.status == "active" && $0.targetClientId == model.targetClient }) {
      return session.retrievalRecorded == true
        ? "Retrieval recorded for this session."
        : "Retrieval not recorded yet. Authorization is not retrieval."
    }
    return "No active session for this application."
  }

  private func conversationSummary(for clientId: String) -> String {
    if clientId == "cursor" {
      return "Conversation: Cursor has no conversation link. Continue brings Cursor forward."
    }
    if let binding = model.linkedBinding(clientId) {
      if binding.staleAt != nil {
        return "Conversation: \(binding.label) is marked stale. Reopen is refused until the link is replaced."
      }
      return "Conversation: \(binding.label) is linked."
    }
    return "Conversation: none linked. Continue opens the application. Paste a chat link in Chats to reopen a previous conversation."
  }

  private func selection(_ id: String) -> Binding<Bool> {
    Binding(
      get: { model.selectedMessageIds.contains(id) },
      set: { selected in
        if selected { model.selectedMessageIds.insert(id) }
        else { model.selectedMessageIds.remove(id) }
      }
    )
  }
}

func appTitleFor(_ clientId: String) -> String {
  desktopChatApps.first { $0.id == clientId }?.title ?? clientId
}

struct MemoryPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        TextField("Search", text: $model.query)
        Picker("Application", selection: $model.filterClient) {
          Text("All").tag("")
          ForEach(desktopChatApps) { app in
            Text(app.title).tag(app.id)
          }
        }
        .frame(width: 160)
        Button("Apply") {
          guard let id = model.selectedProjectId else { return }
          Task { try? await model.loadProject(id) }
        }
      }
      if !model.drafts.isEmpty {
        Text("Drafts waiting for approval").font(.headline)
        ForEach(model.drafts) { draft in
          VStack(alignment: .leading, spacing: 4) {
            Text("\(draft.sourceClient) · \(draft.role) · draft · \(draft.captureMethod)")
              .font(.caption)
              .foregroundStyle(.secondary)
            Text(draft.text).textSelection(.enabled)
            Button("Approve") { Task { await model.approveDraft(draft.id) } }
          }
          .padding(.vertical, 4)
        }
      }
      List(model.messages, selection: $model.selectedMessageIds) { message in
        VStack(alignment: .leading, spacing: 4) {
          Text("\(message.sourceClient) · \(message.role) · \(message.captureMethod)")
            .font(.caption)
            .foregroundStyle(.secondary)
          Text(message.text).textSelection(.enabled)
          if let modelName = message.sourceModel {
            Text("Model \(modelName)").font(.caption2).foregroundStyle(.secondary)
          }
        }
        .padding(.vertical, 4)
        .tag(message.id)
      }
    }
    .padding(.horizontal, 12)
  }
}

struct DesktopChatApp: Identifiable {
  let id: String
  let title: String
  let bundlePath: String
  let bundleIds: [String]
  let unlinkedStatus: String
  let linkedStatus: String
  let pasteLabel: String
  let canBind: Bool
}

struct IntegrationLine: Identifiable {
  var id: String { label }
  let label: String
  let value: String
}

let desktopChatApps: [DesktopChatApp] = [
  DesktopChatApp(
    id: "chatgpt",
    title: "ChatGPT",
    bundlePath: "/Applications/ChatGPT.app",
    bundleIds: ["com.openai.codex", "com.openai.chat"],
    unlinkedStatus: "No chat link. A new chat can be opened in ChatGPT.app. Its name is not set from here.",
    linkedStatus: "Linked to the chat whose link you pasted. The sidebar title was not read.",
    pasteLabel: "Paste the ChatGPT chat link",
    canBind: true
  ),
  DesktopChatApp(
    id: "cursor",
    title: "Cursor",
    bundlePath: "/Applications/Cursor.app",
    bundleIds: ["com.todesktop.230313mzl4w4u92"],
    unlinkedStatus: "No supported conversation link. A connected MCP server does not create or reopen a named chat.",
    linkedStatus: "No supported conversation link. A connected MCP server does not create or reopen a named chat.",
    pasteLabel: "",
    canBind: false
  ),
  DesktopChatApp(
    id: "grok",
    title: "Grok",
    bundlePath: "",
    bundleIds: [],
    unlinkedStatus: "Grok chat uses the official grok.com panel. Grok Bot is a different application.",
    linkedStatus: "Linked to the grok.com conversation URL. The window title was not read.",
    pasteLabel: "Paste the Grok conversation URL",
    canBind: true
  ),
  DesktopChatApp(
    id: "claude-desktop",
    title: "Claude Desktop",
    bundlePath: "/Applications/Claude.app",
    bundleIds: ["com.anthropic.claudefordesktop"],
    unlinkedStatus: "No chat link. Claude Desktop can open a new chat, and it cannot name that chat from here.",
    linkedStatus: "Linked to the chat id you pasted. The sidebar title was not read.",
    pasteLabel: "Paste the Claude chat link",
    canBind: true
  ),
]

struct ChatsPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    let projectName = model.selectedProject?.name ?? "No project selected"
    VStack(alignment: .leading, spacing: 16) {
      Text("Project: \(projectName)").font(.title2)
      ForEach(desktopChatApps) { app in
        let linked = model.linkedBinding(app.id)
        VStack(alignment: .leading, spacing: 8) {
          chatBlock(
            title: app.title,
            status: linked == nil ? app.unlinkedStatus : app.linkedStatus,
            create: { model.createOrConnect(app) },
            open: { model.openChat(app) },
            openEnabled: app.canBind ? (linked != nil && linked?.staleAt == nil) : true
          )
          if app.canBind {
            if let linked {
              if linked.staleAt != nil {
                Text("This link is marked stale. Paste a current chat link after removing it.")
                  .font(.caption)
                  .foregroundStyle(.secondary)
              } else {
                Button("Mark \(app.title) link stale") { Task { await model.markBindingStale(linked.id) } }
              }
              Button("Remove \(app.title) link") { Task { await model.removeBinding(linked.id) } }
            } else {
              TextField(app.pasteLabel, text: chatLink(app))
              HStack {
                Button("Paste chat link") { model.pasteChatLink(app) }
                Button("Save pasted chat link") { Task { await model.connectChatLink(app) } }
                  .disabled((model.chatLinks[app.id] ?? "").trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
              }
            }
          }
        }
      }
      Text("Name a ChatGPT chat with Cmd+Option+R and copy its link with Cmd+Option+L. Claude Desktop has no title parameter; paste the chat URL, which ends in the conversation id. Paste chat link reads the clipboard once. Cursor has no equivalent link. Nothing is sent automatically.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .padding(16)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
  }

  private func chatLink(_ app: DesktopChatApp) -> Binding<String> {
    Binding(
      get: { model.chatLinks[app.id] ?? "" },
      set: { value in
        var links = model.chatLinks
        links[app.id] = value
        model.chatLinks = links
      }
    )
  }

  private func chatBlock(
    title: String,
    status: String,
    create: @escaping () -> Void,
    open: @escaping () -> Void,
    openEnabled: Bool
  ) -> some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.headline)
      Text(status).font(.callout)
      HStack {
        Button("Create or connect conversation", action: create)
        Button("Open conversation", action: open).disabled(!openEnabled)
      }
    }
  }
}

struct CapturePane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      Picker("Source application", selection: $model.sourceClient) {
        ForEach(desktopChatApps) { app in
          Text(app.title).tag(app.id)
        }
      }
      Picker("Role", selection: $model.role) {
        Text("User input").tag("user")
        Text("Assistant output").tag("assistant")
      }
      Picker("Conversation", selection: $model.selectedConversationId) {
        Text("New conversation").tag("")
        ForEach(model.conversations) { conversation in
          Text(conversation.title).tag(conversation.id)
        }
      }
      Text("Import reads the clipboard once, when you press the button. It does not watch the clipboard. Typed text is saved as a draft until you approve it. Repeating the same text leaves the original record unchanged.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Button("Save typed text as draft") { Task { await model.saveTypedDraft() } }
      Button("Import clipboard into this project") { Task { await model.importClipboard() } }
      TextEditor(text: $model.captureText)
        .font(.body)
        .frame(minHeight: 180)
    }
    .formStyle(.grouped)
    .padding(12)
  }
}

struct ContextPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Picker("Target application", selection: $model.targetClient) {
        ForEach(desktopChatApps) { app in
          Text(app.title).tag(app.id)
        }
      }
      .frame(width: 240)
      Text("Mode: manual. The preview is the exact text that Copy will place on the clipboard.")
        .font(.caption)
        .foregroundStyle(.secondary)
      ScrollView {
        Text(model.preview.isEmpty ? "No preview yet." : model.preview)
          .font(.body.monospaced())
          .textSelection(.enabled)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      .frame(minHeight: 220)
      Text(model.findings).font(.callout)
      HStack {
        Button("Preview and activate") { Task { await model.reviewAndActivate() } }
        Button("Acknowledge findings and activate") { Task { await model.acknowledgeAndActivate() } }
        Button("Copy approved text") { Task { await model.copyPreview() } }
      }
    }
    .padding(16)
  }
}

struct SessionPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let project = model.selectedProject {
        Text(project.name).font(.title2)
      }
      List(selection: $model.selectedSessionId) {
        ForEach(model.sessions) { session in
          VStack(alignment: .leading, spacing: 4) {
            Text("\(appTitleFor(session.targetClientId ?? "")) · \(session.status)")
            Text(session.status == "active" ? "Authorized until the session ends" : "Not authorized")
              .font(.caption)
              .foregroundStyle(.secondary)
            if let mode = session.retrievalMode {
              Text("Mode \(mode)").font(.caption).foregroundStyle(.secondary)
            }
            if session.captureEnabled {
              Text("Session capture enabled").font(.caption).foregroundStyle(.secondary)
            }
          }
          .tag(session.id)
        }
      }
      Toggle("Allow session capture for a confirmed binding", isOn: $model.captureEnabled)
        .onChange(of: model.captureEnabled) { _, enabled in
          Task { await model.setCapture(enabled) }
        }
      Text("Session capture does not read windows in this build. A matching confirmed binding is required before the Core will store a completed draft.")
        .font(.caption)
        .foregroundStyle(.secondary)
      TextField("Binding label", text: $model.bindingLabel)
      TextField("External conversation id, if you know it", text: $model.bindingRef)
      HStack {
        Button("Save binding") { Task { await model.saveBinding() } }
        Button("Close selected session") { Task { await model.closeSession() } }
        Button("Revoke selected session") { Task { await model.revokeSession() } }
      }
      ForEach(model.bindings) { binding in
        HStack {
          VStack(alignment: .leading) {
            Text("\(binding.label) · \(appTitleFor(binding.clientId)) · \(binding.verificationStatus == "user_confirmed" ? "confirmed" : "not confirmed")")
          }
          Spacer()
          if binding.verificationStatus != "user_confirmed" {
            Button("Confirm") { Task { await model.confirmBinding(binding.id) } }
          }
          Button("Remove") { Task { await model.removeBinding(binding.id) } }
        }
      }
      Text("A binding is one you declare. The window title is not an identifier. Closing or revoking a session stops later retrieval and leaves text already pasted where it is.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .padding(12)
  }
}

struct AppsPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    let running = model.runningBundles()
    List(model.adapters) { adapter in
      VStack(alignment: .leading, spacing: 6) {
        Text(adapter.displayName).font(.headline)
        let detected = adapter.bundleIds.contains { running.contains($0) }
        Text(detected ? "Application detected" : "Application not detected")
          .font(.caption)
        if let app = desktopChatApps.first(where: { $0.id == adapter.id }) {
          ForEach(model.statusLines(for: app)) { line in
            Text("\(line.label): \(line.value)")
              .font(.caption)
          }
        }
        ForEach(adapter.capabilities.filter { $0.name != "mcp" }) { capability in
          Text("\(capability.name): \(capability.state)")
            .font(.caption)
          Text(capability.evidence)
            .font(.caption2)
            .foregroundStyle(.secondary)
        }
      }
      .padding(.vertical, 6)
    }
    Text("A detected application is not a connection. Configuration, a running MCP process, a handshake, tool discovery, a valid credential, an authorized project, an active session, and a recorded retrieval are separate checks.")
      .font(.caption)
      .padding(12)
  }
}

struct SettingsPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      LabeledContent("Core") { Text(model.coreUp ? "Listening on 127.0.0.1" : "Unavailable") }
      Text(model.coreDetail).font(.caption).foregroundStyle(.secondary)
      Button("Recheck Core") { Task { await model.refresh() } }
      Text("If the Core is down, press Recheck Core. The app starts a Core only when nothing healthy is listening. If Claude Desktop has no MCP process, quit Claude completely and reopen it. If Cursor has no MCP process, turn the ContextBridge server off and on, then open a new agent chat. Cursor MCP is configured in the Cursor project, so this window checks the current directory, each project folder, and Cursor's recorded workspace folders. MCP launchers can use the installed runtime under the storage folder after install-runtime. This window does not edit application configuration.")
        .font(.caption)
        .foregroundStyle(.secondary)
      LabeledContent("Storage") { Text(NSHomeDirectory() + "/.contextbridge") }
      LabeledContent("Accessibility") { Text(model.accessibility) }
      Text("Accessibility is required to read a ChatGPT, Cursor, or Claude Desktop window. Clipboard import, project memory, and session copy do not need it. The app never watches unrelated conversations and never presses Send.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("To grant it: open System Settings, go to Privacy & Security, open Accessibility, and turn on ContextBridge. If a rebuild replaced the app, remove the old ContextBridge entry and add this copy. Then press Recheck.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Button("Open Accessibility settings") { model.openAccessibilitySettings() }
        Button("Recheck") { model.recheckAccessibility(prompt: false) }
        Button("Request permission once") { model.recheckAccessibility(prompt: true) }
      }
      ForEach(desktopChatApps) { app in
        Section(app.title) {
          ForEach(model.statusLines(for: app)) { line in
            LabeledContent(line.label) { Text(line.value) }
          }
        }
      }
      Text(model.diagnostics).font(.caption).foregroundStyle(.secondary)
      Text("The dashboard token stays in the config file. This window does not show it. This Mac has no code-signing identity available to the build, so each rebuild is ad-hoc signed and macOS treats it as a new app. That is why an Accessibility grant disappears after a rebuild. Keeping one signed copy in Applications preserves the grant until the next rebuild. A stable Apple Development or Developer ID signature would keep the grant across rebuilds.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .formStyle(.grouped)
    .padding(12)
  }
}

struct RecoveryItem: Identifiable {
  let id = UUID()
  let message: String
}

struct ReceiptRow: Identifiable, Decodable {
  let id: String
  let checkName: String
  let detail: String
  let createdAt: String
}

struct ProjectRow: Identifiable, Decodable {
  let id: String
  let name: String
  let rootPath: String?
  let archivedAt: String?
}

struct DeleteMemoryRow: Decodable {
  let id: String
  let deleted: Bool
}

struct CapturePolicyRow: Decodable {
  let policy: String
}

struct ContextPreviewRow: Decodable {
  let text: String
  let byteLength: Int
}

struct MemoryRow: Identifiable, Decodable, Hashable {
  let id: String
  let sourceClient: String
  let sourceModel: String?
  let role: String
  let text: String
  let captureMethod: String
  let capturedAt: String?
  let authorizationStatus: String?
}

struct SessionRow: Identifiable, Decodable, Hashable {
  let id: String
  let targetClientId: String?
  let retrievalMode: String?
  let status: String
  let expiresAt: String
  let captureEnabled: Bool
  let retrievalRecorded: Bool?
  let messageIds: [String]?
}

struct ConversationRow: Identifiable, Decodable {
  let id: String
  let title: String
}

struct BindingRow: Identifiable, Decodable {
  let id: String
  let clientId: String
  let label: String
  let externalRef: String?
  let verificationStatus: String
  let staleAt: String?
}

struct WorkspaceRow: Identifiable, Decodable {
  let id: String
  let projectId: String
  let clientId: String
  let externalRef: String
  let title: String
  let createdAt: String?
}

struct DeliveryRow: Decodable {
  let state: String
}

struct DiagnosticsRow: Decodable {
  let clients: [ClientIntegrationRow]
}

struct ClientIntegrationRow: Decodable {
  let clientId: String
  let credentialValid: Bool
  let projectAuthorized: Bool
  let handshakeAt: String?
  let lastMethod: String?
  let toolsDiscovered: Bool
  let lastToolName: String?
  let activeSession: Bool
  let retrievalRecorded: Bool
}

struct AdapterRow: Identifiable, Decodable {
  let id: String
  let displayName: String
  let bundleIds: [String]
  let capabilities: [CapabilityRow]
}

struct CapabilityRow: Identifiable, Decodable {
  var id: String { name }
  let name: String
  let state: String
  let evidence: String
}

struct FindingRow: Decodable {
  let category: String
}

struct PreviewBody: Decodable {
  let delivery: String
  let findings: [FindingRow]
}

struct ReviewBody: Decodable {
  let preview: PreviewBody
}

struct LocalGrant: Decodable, Identifiable {
  let id: String
  let clientId: String
  let projectIds: [String]
}

struct SharingState: Decodable { let autoShare: Bool }

struct LocalActivity: Decodable {
  let clientId: String
  let lastReadAt: String?
  let lastWriteAt: String?

  var summary: String {
    let read = lastReadAt ?? ""
    let write = lastWriteAt ?? ""
    guard let date = ProductCopy.parsedDate(max(read, write)) else { return "No activity yet" }
    let formatter = RelativeDateTimeFormatter()
    formatter.unitsStyle = .abbreviated
    let time = abs(date.timeIntervalSinceNow) < 10 ? "just now" : formatter.localizedString(for: date, relativeTo: Date())
    return (write >= read ? "Last saved " : "Last read ") + time
  }
}

struct CoreAPI {
  func activity(_ id: String) async throws -> [LocalActivity] {
    try await send("GET", "/api/v1/projects/\(id)/mcp-activity")
  }

  func sharing(_ id: String, enable: Bool? = nil) async throws -> SharingState {
    let path = "/api/v1/projects/\(id)/shared-memory"
    if let enable { return try await send("POST", path, ["autoShare": enable, "confirm": true]) }
    return try await send("GET", path)
  }

  func note(_ id: String, text: String, client: String) async throws -> MemoryRow {
    try await send("POST", "/api/v1/projects/\(id)/notes",
      ["text": text, "clientId": client, "confirm": true])
  }

  func grants() async throws -> [LocalGrant] { try await send("GET", "/api/v1/local-mcp") }

  func changeAccess(_ grant: LocalGrant, project: String) async throws -> LocalGrant {
    let action = grant.projectIds.contains(project) ? "revoke-project" : "grant-project"
    return try await send("POST", "/api/v1/mcp-clients/\(grant.id)/\(action)",
      ["projectId": project, "localClient": grant.clientId, "confirm": true])
  }

  private let base = URL(string: "http://127.0.0.1:47321")!

  func health() async throws -> Bool {
    var request = URLRequest(url: try endpoint("/api/v1/health"))
    request.timeoutInterval = 5
    let (data, response) = try await URLSession.shared.data(for: request)
    guard let http = response as? HTTPURLResponse, http.statusCode == 200 else { return false }
    return String(data: data, encoding: .utf8)?.contains("\"ok\"") == true
  }

  func projects() async throws -> [ProjectRow] { try await send("GET", "/api/v1/projects") }

  func createProject(name: String) async throws -> ProjectRow {
    try await send("POST", "/api/v1/projects", ["name": name])
  }

  func rename(id: String, name: String) async throws -> ProjectRow {
    try await send("POST", "/api/v1/projects/\(id)/rename", ["name": name])
  }

  func archive(id: String) async throws -> ProjectRow {
    try await send("POST", "/api/v1/projects/\(id)/archive")
  }

  func restore(id: String) async throws -> ProjectRow {
    try await send("POST", "/api/v1/projects/\(id)/restore")
  }

  func approve(messageId: String) async throws -> MemoryRow {
    try await send("POST", "/api/v1/memory/messages/\(messageId)/approve")
  }

  func deleteMemory(messageId: String) async throws -> DeleteMemoryRow {
    try await send("POST", "/api/v1/memory/messages/\(messageId)/delete", ["confirm": true])
  }

  func capturePolicy(projectId: String) async throws -> CapturePolicyRow {
    try await send("GET", "/api/v1/projects/\(projectId)/capture-policy")
  }

  func setCapturePolicy(projectId: String, policy: String) async throws -> CapturePolicyRow {
    try await send("POST", "/api/v1/projects/\(projectId)/capture-policy", ["policy": policy])
  }

  func contextPreview(projectId: String, query: String) async throws -> ContextPreviewRow {
    var body: [String: Any] = [:]
    if !query.isEmpty { body["query"] = query }
    return try await send("POST", "/api/v1/projects/\(projectId)/context-preview", body)
  }

  func memory(projectId: String, clientId: String, query: String, status: String) async throws -> [MemoryRow] {
    var path = "/api/v1/projects/\(projectId)/memory"
    var items: [URLQueryItem] = [URLQueryItem(name: "status", value: status)]
    if !clientId.isEmpty { items.append(URLQueryItem(name: "clientId", value: clientId)) }
    if !query.isEmpty { items.append(URLQueryItem(name: "q", value: query)) }
    var components = URLComponents()
    components.queryItems = items
    path += components.percentEncodedQuery.map { "?\($0)" } ?? ""
    return try await send("GET", path)
  }

  enum CoreProbe { case healthy, down, other }

  func probe() async -> CoreProbe {
    var request = URLRequest(url: endpointUnsafe("/api/v1/health"))
    request.timeoutInterval = 1.5
    do {
      let (data, response) = try await URLSession.shared.data(for: request)
      guard let http = response as? HTTPURLResponse else { return .other }
      if http.statusCode == 200, String(data: data, encoding: .utf8)?.contains("\"ok\"") == true {
        return .healthy
      }
      return .other
    } catch let error as URLError where error.code == .timedOut {
      return .other
    } catch {
      return .down
    }
  }

  func conversations(projectId: String) async throws -> [ConversationRow] {
    try await send("GET", "/api/v1/projects/\(projectId)/conversations")
  }

  func bindings(projectId: String) async throws -> [BindingRow] {
    try await send("GET", "/api/v1/projects/\(projectId)/bindings")
  }

  func workspaces(projectId: String) async throws -> [WorkspaceRow] {
    try await send("GET", "/api/v1/projects/\(projectId)/workspaces")
  }

  func replaceWorkspace(projectId: String, clientId: String, externalRef: String, title: String) async throws -> WorkspaceRow {
    try await send("POST", "/api/v1/workspaces", [
      "projectId": projectId,
      "clientId": clientId,
      "externalRef": externalRef,
      "title": title,
      "replace": true,
    ])
  }

  func capture(
    projectId: String,
    clientId: String,
    role: String,
    text: String,
    conversationId: String,
    captureMethod: String = "clipboard",
    confirm: Bool = true
  ) async throws -> MemoryRow {
    var body: [String: Any] = [
      "projectId": projectId,
      "clientId": clientId,
      "role": role,
      "text": text,
      "captureMethod": captureMethod,
      "confirm": confirm,
    ]
    if !conversationId.isEmpty { body["conversationId"] = conversationId }
    return try await send("POST", "/api/v1/memory/messages", body)
  }

  func sessions(projectId: String) async throws -> [SessionRow] {
    try await send("GET", "/api/v1/projects/\(projectId)/context-sessions")
  }

  func createSession(projectId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions", ["projectId": projectId, "ttlSeconds": 28_800])
  }

  func selectClient(sessionId: String, clientId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/client", ["clientId": clientId])
  }

  func review(sessionId: String, messageIds: [String], acknowledge: Bool = false) async throws -> ReviewBody {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/review", [
      "mode": "manual",
      "messageIds": messageIds,
      "acknowledgeFindings": acknowledge,
    ])
  }

  func activate(sessionId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/activate", ["confirm": true])
  }

  func preview(sessionId: String) async throws -> PreviewBody {
    try await send("GET", "/api/v1/context-sessions/\(sessionId)/preview")
  }

  func close(sessionId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/close")
  }

  func revoke(sessionId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/revoke")
  }

  func recordDelivery(sessionId: String, destinationClientId: String) async throws -> DeliveryRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/delivery", [
      "mechanism": "clipboard",
      "destinationClientId": destinationClientId,
    ])
  }

  func createBinding(projectId: String, clientId: String, label: String, externalRef: String) async throws -> BindingRow {
    var body: [String: Any] = ["projectId": projectId, "clientId": clientId, "label": label]
    if !externalRef.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
      body["externalRef"] = externalRef
    }
    return try await send("POST", "/api/v1/bindings", body)
  }

  func confirmBinding(_ id: String) async throws -> BindingRow {
    try await send("POST", "/api/v1/bindings/\(id)/confirm")
  }

  func removeBinding(_ id: String) async throws -> BindingRow {
    try await send("POST", "/api/v1/bindings/\(id)/remove")
  }

  func markBindingStale(_ id: String) async throws -> BindingRow {
    try await send("POST", "/api/v1/bindings/\(id)/stale")
  }

  func createHandoff(
    projectId: String,
    sourceClient: String,
    destinationClient: String,
    text: String,
    conversationId: String? = nil,
    bindingId: String? = nil
  ) async throws -> HandoffRow {
    var body: [String: Any] = [
      "projectId": projectId,
      "sourceClient": sourceClient,
      "destinationClient": destinationClient,
      "text": text,
      "confirm": true,
    ]
    if let conversationId, !conversationId.isEmpty {
      body["conversationId"] = conversationId
    }
    if let bindingId, !bindingId.isEmpty {
      body["bindingId"] = bindingId
    }
    return try await send("POST", "/api/v1/handoffs", body)
  }

  func handoffs(projectId: String) async throws -> [HandoffRow] {
    try await send("GET", "/api/v1/projects/\(projectId)/handoffs")
  }

  func receipts(handoffId: String) async throws -> [ReceiptRow] {
    try await send("GET", "/api/v1/handoffs/\(handoffId)/receipts")
  }

  func saveHandoffResult(handoffId: String, text: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/result", [
      "text": text,
      "confirm": true,
    ])
  }

  func approveHandoffResult(handoffId: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/result/approve")
  }

  func recordHandoffDelivery(handoffId: String, status: String, mechanism: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/delivery", [
      "status": status,
      "mechanism": mechanism,
    ])
  }

  func recordConversationCheck(handoffId: String, conversationId: String? = nil, conversationCheck: String) async throws -> HandoffRow {
    var body: [String: Any] = ["conversationCheck": conversationCheck]
    if let conversationId, !conversationId.isEmpty { body["conversationId"] = conversationId }
    return try await send("POST", "/api/v1/handoffs/\(handoffId)/conversation", body)
  }

  func recordResultReturned(handoffId: String, status: String, mechanism: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/result/delivery", [
      "status": status,
      "mechanism": mechanism,
    ])
  }

  func failHandoff(handoffId: String, detail: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/fail", ["detail": detail])
  }

  func cancelHandoff(handoffId: String) async throws -> HandoffRow {
    try await send("POST", "/api/v1/handoffs/\(handoffId)/cancel")
  }

  func compatible() async -> Bool {
    var request = URLRequest(url: endpointUnsafe("/api/v1/health"))
    request.timeoutInterval = 1.5
    do {
      let (data, response) = try await URLSession.shared.data(for: request)
      guard let http = response as? HTTPURLResponse, http.statusCode == 200,
            let json = try JSONSerialization.jsonObject(with: data) as? [String: Any],
            let migration = json["migration"] as? Int
      else { return false }
      return migration >= 10
    } catch {
      return false
    }
  }

  func setCapture(sessionId: String, enabled: Bool) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/capture", ["enabled": enabled])
  }

  func attachBinding(sessionId: String, bindingId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/binding", ["bindingId": bindingId])
  }

  func captureMessage(sessionId: String, bindingId: String, role: String, text: String, complete: Bool) async throws -> MemoryRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/capture-message", [
      "bindingId": bindingId,
      "role": role,
      "text": text,
      "complete": complete,
    ])
  }

  func adapters() async throws -> [AdapterRow] { try await send("GET", "/api/v1/adapters") }

  func diagnostics() async throws -> DiagnosticsRow { try await send("GET", "/api/v1/diagnostics") }

  private func send<T: Decodable>(_ method: String, _ path: String, _ body: [String: Any]? = nil) async throws -> T {
    var request = URLRequest(url: try endpoint(path))
    request.httpMethod = method
    request.timeoutInterval = 5
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(try token())", forHTTPHeaderField: "Authorization")
    if let body { request.httpBody = try JSONSerialization.data(withJSONObject: body) }
    let (data, response) = try await URLSession.shared.data(for: request)
    let http = response as? HTTPURLResponse
    guard let http, (200..<300).contains(http.statusCode) else {
      let raw = String(data: data, encoding: .utf8) ?? "The Core refused the request."
      let message = Self.apiMessage(raw)
      throw NSError(domain: "ContextBridge", code: http?.statusCode ?? 0, userInfo: [NSLocalizedDescriptionKey: message])
    }
    return try JSONDecoder().decode(T.self, from: data)
  }

  private static func apiMessage(_ raw: String) -> String {
    guard let data = raw.data(using: .utf8),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let error = json["error"] as? [String: Any],
          let message = error["message"] as? String else { return raw }
    return message
  }

  private func endpointUnsafe(_ path: String) -> URL {
    URL(string: path, relativeTo: base)?.absoluteURL ?? base
  }

  private func endpoint(_ path: String) throws -> URL {
    guard let url = URL(string: path, relativeTo: base)?.absoluteURL else {
      throw NSError(domain: "ContextBridge", code: 2, userInfo: [NSLocalizedDescriptionKey: "Bad Core URL."])
    }
    return url
  }

  private func token() throws -> String {
    let file = URL(fileURLWithPath: NSHomeDirectory()).appending(path: ".contextbridge/config/auth-token")
    let value = try String(contentsOf: file, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
    if value.count < 32 { throw NSError(domain: "ContextBridge", code: 1, userInfo: [NSLocalizedDescriptionKey: "The Core token file is missing."]) }
    return value
  }
}
