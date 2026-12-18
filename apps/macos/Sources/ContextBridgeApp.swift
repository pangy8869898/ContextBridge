import AppKit
import ApplicationServices
import SwiftUI

@main
struct ContextBridgeApp: App {
  @StateObject private var model = ContextModel()

  var body: some Scene {
    WindowGroup {
      ContentView()
        .environmentObject(model)
        .frame(minWidth: 960, minHeight: 640)
    }
    .windowStyle(.titleBar)
    .commands {
      CommandGroup(replacing: .newItem) {}
    }
  }
}

@MainActor
final class ContextModel: ObservableObject {
  @Published var projects: [ProjectRow] = []
  @Published var selectedProjectId: String?
  @Published var messages: [MemoryRow] = []
  @Published var selectedMessageIds: Set<String> = []
  @Published var sessions: [SessionRow] = []
  @Published var adapters: [AdapterRow] = []
  @Published var diagnostics = "Core has not been checked."
  @Published var coreUp = false
  @Published var accessibility = "unverified"
  @Published var notice = ""
  @Published var preview = ""
  @Published var findings = ""
  @Published var sourceClient = "chatgpt"
  @Published var targetClient = "cursor"
  @Published var role = "user"
  @Published var captureText = ""
  @Published var filterClient = ""
  @Published var query = ""
  private var activeSessionId: String?
  private let api = CoreAPI()

  var selectedProject: ProjectRow? {
    projects.first { $0.id == selectedProjectId }
  }

  func refresh() async {
    do {
      coreUp = try await api.health()
      diagnostics = coreUp ? "Core is listening on 127.0.0.1." : "Core did not answer."
      if coreUp {
        projects = try await api.projects()
        if selectedProjectId == nil { selectedProjectId = projects.first { $0.archivedAt == nil }?.id }
        adapters = try await api.adapters()
        accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
        if let id = selectedProjectId { try await loadProject(id) }
      }
    } catch {
      coreUp = false
      diagnostics = "Core is unavailable. \(error.localizedDescription)"
    }
  }

  func loadProject(_ id: String) async throws {
    selectedProjectId = id
    messages = try await api.memory(projectId: id, clientId: filterClient, query: query)
    sessions = try await api.sessions(projectId: id)
  }

  func createProject(name: String) async {
    await perform {
      let project = try await self.api.createProject(name: name)
      self.selectedProjectId = project.id
      try await self.loadProject(project.id)
      self.projects = try await self.api.projects()
      self.notice = "Created \(project.name)."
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
      self.notice = "Archived the project."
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
    await perform {
      let saved = try await self.api.capture(
        projectId: id,
        clientId: self.sourceClient,
        role: self.role,
        text: text
      )
      try await self.loadProject(id)
      self.notice = "Saved \(saved.role) text from \(saved.sourceClient). It was not sent anywhere."
    }
  }

  func reviewAndActivate() async {
    guard let id = selectedProjectId else { return }
    let ids = Array(selectedMessageIds)
    guard !ids.isEmpty else {
      notice = "Select at least one message."
      return
    }
    await perform {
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
      self.sessions = try await self.api.sessions(projectId: id)
      self.notice = "Session is active. Copy the preview, then paste it yourself. Nothing was submitted."
    }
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

  func copyPreview() {
    guard !preview.isEmpty else {
      notice = "There is no preview to copy."
      return
    }
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(preview, forType: .string)
    notice = "Copied the approved text. Paste it into the other app yourself. ContextBridge did not press Send."
  }

  func closeSession() async {
    guard let id = selectedProjectId, let sessionId = activeSessionId ?? sessions.last?.id else { return }
    await perform {
      _ = try await self.api.close(sessionId: sessionId)
      self.sessions = try await self.api.sessions(projectId: id)
      self.activeSessionId = nil
      self.notice = "Session closed. Further retrieval through this session is refused."
    }
  }

  func runningBundles() -> Set<String> {
    Set(NSWorkspace.shared.runningApplications.compactMap(\.bundleIdentifier))
  }

  private func perform(_ work: () async throws -> Void) async {
    do {
      try await work()
    } catch {
      notice = error.localizedDescription
    }
  }
}

struct ContentView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var section = "Memory"
  @State private var projectName = ""

  var body: some View {
    NavigationSplitView {
      List(selection: $model.selectedProjectId) {
        ForEach(model.projects) { project in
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
            Button("Archive") { Task { await model.archiveSelected() } }
          }
        }
        .padding(12)
      }
    } detail: {
      VStack(alignment: .leading, spacing: 0) {
        Picker("Section", selection: $section) {
          ForEach(["Memory", "Capture", "Context", "Session", "Apps", "Settings"], id: \.self, content: Text.init)
        }
        .pickerStyle(.segmented)
        .padding(12)
        Group {
          switch section {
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

struct MemoryPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack {
        TextField("Search", text: $model.query)
        Picker("Application", selection: $model.filterClient) {
          Text("All").tag("")
          Text("ChatGPT").tag("chatgpt")
          Text("Cursor").tag("cursor")
        }
        .frame(width: 160)
        Button("Apply") {
          guard let id = model.selectedProjectId else { return }
          Task { try? await model.loadProject(id) }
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

struct CapturePane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      Picker("Source application", selection: $model.sourceClient) {
        Text("ChatGPT").tag("chatgpt")
        Text("Cursor").tag("cursor")
      }
      Picker("Role", selection: $model.role) {
        Text("User input").tag("user")
        Text("Assistant output").tag("assistant")
      }
      TextEditor(text: $model.captureText)
        .font(.body)
        .frame(minHeight: 180)
      Text("Import reads the clipboard once, when you press the button. It does not watch the clipboard.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Button("Import clipboard into this project") { Task { await model.importClipboard() } }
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
        Text("Cursor").tag("cursor")
        Text("ChatGPT").tag("chatgpt")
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
        Button("Copy approved text") { model.copyPreview() }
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
      List(model.sessions) { session in
        VStack(alignment: .leading, spacing: 4) {
          Text("\(session.targetClientId ?? "no target") · \(session.status)")
          Text("Expires \(session.expiresAt)").font(.caption).foregroundStyle(.secondary)
          if let mode = session.retrievalMode {
            Text("Mode \(mode)").font(.caption).foregroundStyle(.secondary)
          }
        }
      }
      Button("Close latest session") { Task { await model.closeSession() } }
      Text("Closing a session refuses later retrieval. Text already pasted into another app stays there.")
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
        Text(detected ? "Process detected" : "Process not detected")
          .font(.caption)
        ForEach(adapter.capabilities) { capability in
          Text("\(capability.name): \(capability.state)")
            .font(.caption)
          Text(capability.evidence)
            .font(.caption2)
            .foregroundStyle(.secondary)
        }
      }
      .padding(.vertical, 6)
    }
    Text("A detected process is not a connection. Cursor MCP stays disconnected until a real handshake is observed.")
      .font(.caption)
      .padding(12)
  }
}

struct SettingsPane: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      LabeledContent("Core") { Text(model.coreUp ? "Listening on 127.0.0.1" : "Unavailable") }
      LabeledContent("Storage") { Text(NSHomeDirectory() + "/.contextbridge") }
      LabeledContent("Accessibility") { Text(model.accessibility) }
      LabeledContent("Cursor MCP") { Text("disconnected") }
      Text(model.diagnostics).font(.caption).foregroundStyle(.secondary)
      Text("The dashboard token stays in the config file. This window does not show it.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .formStyle(.grouped)
    .padding(12)
  }
}

struct ProjectRow: Identifiable, Decodable {
  let id: String
  let name: String
  let archivedAt: String?
}

struct MemoryRow: Identifiable, Decodable, Hashable {
  let id: String
  let sourceClient: String
  let sourceModel: String?
  let role: String
  let text: String
  let captureMethod: String
}

struct SessionRow: Identifiable, Decodable {
  let id: String
  let targetClientId: String?
  let retrievalMode: String?
  let status: String
  let expiresAt: String
}

struct AdapterRow: Identifiable, Decodable {
  var id: String { displayName }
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

struct CoreAPI {
  private let base = URL(string: "http://127.0.0.1:47321")!

  func health() async throws -> Bool {
    let (data, response) = try await URLSession.shared.data(from: try endpoint("/api/v1/health"))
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

  func memory(projectId: String, clientId: String, query: String) async throws -> [MemoryRow] {
    var path = "/api/v1/projects/\(projectId)/memory"
    var items: [URLQueryItem] = []
    if !clientId.isEmpty { items.append(URLQueryItem(name: "clientId", value: clientId)) }
    if !query.isEmpty { items.append(URLQueryItem(name: "q", value: query)) }
    if !items.isEmpty {
      var components = URLComponents()
      components.queryItems = items
      path += components.percentEncodedQuery.map { "?\($0)" } ?? ""
    }
    return try await send("GET", path)
  }

  func capture(projectId: String, clientId: String, role: String, text: String) async throws -> MemoryRow {
    try await send("POST", "/api/v1/memory/messages", [
      "projectId": projectId,
      "clientId": clientId,
      "role": role,
      "text": text,
      "captureMethod": "clipboard",
      "confirm": true,
    ])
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

  func close(sessionId: String) async throws -> SessionRow {
    try await send("POST", "/api/v1/context-sessions/\(sessionId)/close")
  }

  func adapters() async throws -> [AdapterRow] { try await send("GET", "/api/v1/adapters") }

  private func send<T: Decodable>(_ method: String, _ path: String, _ body: [String: Any]? = nil) async throws -> T {
    var request = URLRequest(url: try endpoint(path))
    request.httpMethod = method
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(try token())", forHTTPHeaderField: "Authorization")
    if let body { request.httpBody = try JSONSerialization.data(withJSONObject: body) }
    let (data, response) = try await URLSession.shared.data(for: request)
    let http = response as? HTTPURLResponse
    guard let http, (200..<300).contains(http.statusCode) else {
      let message = String(data: data, encoding: .utf8) ?? "The Core refused the request."
      throw NSError(domain: "ContextBridge", code: http?.statusCode ?? 0, userInfo: [NSLocalizedDescriptionKey: message])
    }
    return try JSONDecoder().decode(T.self, from: data)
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
