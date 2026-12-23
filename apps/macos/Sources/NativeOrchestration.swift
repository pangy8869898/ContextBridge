import AppKit
import ApplicationServices
import Foundation

enum NativeOrchestration {
  static let cursorCLI = "/Applications/Cursor.app/Contents/Resources/app/bin/cursor"

  static func chatgptProjectRef(_ name: String) -> String? {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty else { return nil }
    return "name:\(trimmed)"
  }

  static func chatgptProjectName(from ref: String) -> String? {
    guard ref.hasPrefix("name:") else { return nil }
    let name = String(ref.dropFirst(5)).trimmingCharacters(in: .whitespacesAndNewlines)
    return name.isEmpty ? nil : name
  }

  static func folderTitle(_ path: String) -> String {
    FolderAssociation.title(path)
  }

  static func folderLabel(_ path: String) -> String {
    FolderAssociation.label(path)
  }

  static func existingDirectory(_ path: String) -> Bool {
    FolderAssociation.existingDirectory(path)
  }

  static func openCursorWorkspace(_ path: String) -> String {
    guard existingDirectory(path) else {
      return "The associated Cursor folder is missing. Choose the folder again. A ContextBridge project is not a Cursor workspace."
    }
    if FileManager.default.isExecutableFile(atPath: cursorCLI) {
      let process = Process()
      process.executableURL = URL(fileURLWithPath: cursorCLI)
      process.arguments = [path]
      process.standardOutput = FileHandle.nullDevice
      process.standardError = FileHandle.nullDevice
      do {
        try process.run()
      } catch {
        NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
        return "Cursor was opened, but the associated folder could not be requested. Open that folder yourself. A folder open is not an Agent conversation."
      }
    } else {
      NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
      return "Cursor was opened. The Cursor command-line tool was not found, so the associated folder was not requested."
    }
    NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
    return "Asked Cursor to open the associated folder. That is a workspace association, not an Agent conversation. Cursor publishes no Agent conversation id."
  }

  static func openChatGPTProject(named name: String) -> String {
    NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    guard AXIsProcessTrusted() else {
      return "ChatGPT is open. Accessibility is required to select the associated project named \(name). Open that project yourself. A project name is not a project id, and opening a chat is not creating a ChatGPT project."
    }
    if pressExactChatGPTProject(name) {
      return "Asked ChatGPT to open the associated project named \(name). A press is not proof that the project opened. A ChatGPT project is not a conversation."
    }
    return "ChatGPT is open. The associated project named \(name) was not found in the visible window. Open that project yourself. A project name is not a project id."
  }

  static func chatgptProjectVisible(_ name: String) -> Bool {
    guard AXIsProcessTrusted() else { return false }
    let deadline = AXSupport.deadline()
    for bundleId in NativeBridge.preferredBundles(NativeBridge.chatgptBundles) {
      guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundleId })
      else { continue }
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      AXSupport.prepare(axApp)
      var matches: [AXUIElement] = []
      var nodes = 0
      for window in AXSupport.windows(axApp) {
        collectExactMatches(window, name: name, depth: 0, nodes: &nodes, deadline: deadline, into: &matches)
        if AXSupport.expired(deadline) || nodes >= AXSupport.maxNodes { break }
      }
      if matches.contains(where: { element in
        let role = AXSupport.copyString(element, kAXRoleAttribute as String) ?? ""
        return role == (kAXButtonRole as String) || role == (kAXRowRole as String) || role == "AXLink"
      }) {
        return true
      }
    }
    return false
  }

  static func beginChatGPTProjectCreate(named name: String) -> String {
    let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
    NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    guard !trimmed.isEmpty else {
      return "A ChatGPT project needs a name. ContextBridge does not invent a project id."
    }
    guard AXIsProcessTrusted() else {
      return "ChatGPT is open. Accessibility is required to open the ChatGPT Create project dialog. In ChatGPT, choose Add new project, enter the name, then press Create project yourself. A project name is not a project id, and opening a chat is not creating a ChatGPT project."
    }
    if chatgptProjectVisible(trimmed) {
      _ = pressExactChatGPTProject(trimmed)
      return "ChatGPT already shows a project named \(trimmed). That name is not a project id. Confirm the association after the project is selected. ContextBridge did not create another project."
    }
    guard pressNamedChatGPTControl("Add new project") else {
      return "ChatGPT is open. The Add new project control was not found. Create the project in ChatGPT yourself, then type its exact name. ContextBridge does not press Create project."
    }
    let filled = fillChatGPTProjectName(trimmed)
    if filled {
      return "Opened the ChatGPT Create project dialog and filled the name \(trimmed). Press Create project in ChatGPT yourself. ContextBridge does not press Create project. After the project appears, save the association. A project name is not a project id."
    }
    return "Opened the ChatGPT Create project dialog. Enter the name \(trimmed) and press Create project yourself. ContextBridge does not press Create project."
  }

  static func pressNamedChatGPTControl(_ name: String) -> Bool {
    pressExactChatGPTProject(name)
  }

  static func fillChatGPTProjectName(_ name: String) -> Bool {
    let deadline = AXSupport.deadline(after: 4)
    while !AXSupport.expired(deadline) {
      if setChatGPTProjectNameField(name) { return true }
      RunLoop.current.run(until: Date().addingTimeInterval(0.15))
    }
    return false
  }

  private static func setChatGPTProjectNameField(_ name: String) -> Bool {
    let deadline = AXSupport.deadline(after: 1)
    for bundleId in NativeBridge.preferredBundles(NativeBridge.chatgptBundles) {
      guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundleId })
      else { continue }
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      AXSupport.prepare(axApp)
      var nodes = 0
      for window in AXSupport.windows(axApp) {
        if let field = findNamedTextField(window, name: "Project name", depth: 0, nodes: &nodes, deadline: deadline) {
          let set = AXUIElementSetAttributeValue(field, kAXValueAttribute as CFString, name as CFTypeRef)
          let readback = AXSupport.copyString(field, kAXValueAttribute as String) ?? ""
          return set == .success && readback == name
        }
        if AXSupport.expired(deadline) || nodes >= AXSupport.maxNodes { break }
      }
    }
    return false
  }

  private static func findNamedTextField(
    _ element: AXUIElement,
    name: String,
    depth: Int,
    nodes: inout Int,
    deadline: Date
  ) -> AXUIElement? {
    if AXSupport.expired(deadline) || depth > AXSupport.maxDepth || nodes >= AXSupport.maxNodes { return nil }
    nodes += 1
    let role = AXSupport.copyString(element, kAXRoleAttribute as String) ?? ""
    let labels = [
      AXSupport.copyString(element, kAXTitleAttribute as String),
      AXSupport.copyString(element, kAXDescriptionAttribute as String),
    ]
    if role == (kAXTextFieldRole as String), labels.contains(where: { $0 == name }) {
      return element
    }
    for child in AXSupport.documentChildren(element) {
      if let found = findNamedTextField(child, name: name, depth: depth + 1, nodes: &nodes, deadline: deadline) {
        return found
      }
    }
    return nil
  }

  static func pressExactChatGPTProject(_ name: String) -> Bool {
    let deadline = AXSupport.deadline()
    for bundleId in NativeBridge.chatgptBundles {
      guard let app = NSWorkspace.shared.runningApplications.first(where: { $0.bundleIdentifier == bundleId })
      else { continue }
      let axApp = AXUIElementCreateApplication(app.processIdentifier)
      AXSupport.prepare(axApp)
      var matches: [AXUIElement] = []
      var nodes = 0
      for window in AXSupport.windows(axApp) {
        collectExactMatches(window, name: name, depth: 0, nodes: &nodes, deadline: deadline, into: &matches)
        if AXSupport.expired(deadline) || nodes >= AXSupport.maxNodes { break }
      }
      let pressable = matches.filter { element in
        let role = AXSupport.copyString(element, kAXRoleAttribute as String) ?? ""
        return role == (kAXButtonRole as String) || role == (kAXRowRole as String) || role == "AXLink"
      }
      let chosen = pressable.count == 1 ? pressable[0] : (matches.count == 1 ? matches[0] : nil)
      guard let chosen else { continue }
      if AXUIElementPerformAction(chosen, kAXPressAction as CFString) == .success {
        return true
      }
    }
    return false
  }

  private static func collectExactMatches(
    _ element: AXUIElement,
    name: String,
    depth: Int,
    nodes: inout Int,
    deadline: Date,
    into matches: inout [AXUIElement]
  ) {
    if AXSupport.expired(deadline) || depth > AXSupport.maxDepth || nodes >= AXSupport.maxNodes { return }
    nodes += 1
    let labels = [
      AXSupport.copyString(element, kAXTitleAttribute as String),
      AXSupport.copyString(element, kAXDescriptionAttribute as String),
      AXSupport.copyString(element, kAXValueAttribute as String),
    ]
    if labels.contains(where: { $0 == name }) {
      matches.append(element)
    }
    for child in AXSupport.documentChildren(element) {
      collectExactMatches(child, name: name, depth: depth + 1, nodes: &nodes, deadline: deadline, into: &matches)
    }
  }
}

extension ContextModel {
  func currentWorkspace(_ clientId: String) -> WorkspaceRow? {
    workspaces.last { $0.clientId == clientId }
  }

  func chatgptProjectName() -> String? {
    guard let ref = currentWorkspace("chatgpt")?.externalRef else { return nil }
    return NativeOrchestration.chatgptProjectName(from: ref)
  }

  func cursorFolderPath() -> String? {
    currentWorkspace("cursor")?.externalRef
  }

  func refreshAccessibilityTrust() {
    accessibility = AXIsProcessTrusted() ? "trusted" : "permission_required"
    refreshAccountSessions()
  }

  func openAssociatedChatGPT() {
    if let binding = linkedBinding("chatgpt"), let thread = binding.externalRef, binding.staleAt == nil {
      openExternal("codex://threads/\(thread)")
      notice = "Asked ChatGPT to reopen the linked conversation. A deep-link command is not proof that the conversation opened. A conversation is not a ChatGPT project."
      return
    }
    if let name = chatgptProjectName() {
      notice = NativeOrchestration.openChatGPTProject(named: name)
      return
    }
    NativeBridge.activate(bundleIds: NativeBridge.chatgptBundles)
    notice = "ChatGPT is open. No ChatGPT project or conversation is associated with this ContextBridge project yet."
  }

  func openAssociatedCursor() {
    if let path = cursorFolderPath() {
      notice = NativeOrchestration.openCursorWorkspace(path)
      return
    }
    NativeBridge.activate(bundleIds: NativeBridge.cursorBundles)
    notice = "Cursor is open. No Cursor folder is associated with this ContextBridge project yet. Cursor has no Agent conversation id."
  }

  func restoreNativeEnvironments() {
    var notes: [String] = []
    if cursorFolderPath() != nil {
      notes.append(NativeOrchestration.openCursorWorkspace(cursorFolderPath()!))
    }
    if let binding = linkedBinding("chatgpt"), let thread = binding.externalRef, binding.staleAt == nil {
      openExternal("codex://threads/\(thread)")
      notes.append("Asked ChatGPT to reopen the linked conversation.")
    } else if let name = chatgptProjectName() {
      notes.append(NativeOrchestration.openChatGPTProject(named: name))
    }
    if notes.isEmpty {
      notice = "This ContextBridge project has no native ChatGPT or Cursor association to restore."
    } else {
      notice = notes.joined(separator: " ")
    }
  }

  func chooseCursorFolder() {
    let panel = NSOpenPanel()
    panel.canChooseFiles = false
    panel.canChooseDirectories = true
    panel.allowsMultipleSelection = false
    panel.canCreateDirectories = false
    panel.prompt = "Associate"
    panel.message = "Choose the Cursor folder for this ContextBridge project. This associates a workspace. It does not create an Agent conversation."
    panel.directoryURL = FolderAssociation.pickerStart(
      draft: cursorFolderDraft,
      stored: cursorFolderPath(),
      remembered: UserDefaults.standard.string(forKey: "cursorFolderPickerDirectory")
    )
    guard panel.runModal() == .OK, let url = panel.url else { return }
    cursorFolderDraft = url.path
    UserDefaults.standard.set(url.deletingLastPathComponent().path, forKey: "cursorFolderPickerDirectory")
  }

  func saveNativeAssociations() async {
    guard let project = selectedProject else {
      notice = "Select a project first."
      return
    }
    await perform {
      if let ref = NativeOrchestration.chatgptProjectRef(self.chatgptProjectDraft) {
        _ = try await self.api.replaceWorkspace(
          projectId: project.id,
          clientId: "chatgpt",
          externalRef: ref,
          title: self.chatgptProjectDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        )
      }
      let folder = self.cursorFolderDraft.trimmingCharacters(in: .whitespacesAndNewlines)
      if !folder.isEmpty {
        guard NativeOrchestration.existingDirectory(folder) else {
          self.notice = "Choose an existing Cursor folder. A ContextBridge project is not a Cursor workspace."
          return
        }
        _ = try await self.api.replaceWorkspace(
          projectId: project.id,
          clientId: "cursor",
          externalRef: folder,
          title: NativeOrchestration.folderTitle(folder)
        )
      }
      let link = self.chatgptLinkDraft.trimmingCharacters(in: .whitespacesAndNewlines)
      if !link.isEmpty {
        guard let external = self.conversationRef("chatgpt", from: link) else {
          self.notice = "Paste the ChatGPT conversation link that starts with codex://threads/. A project name is not a conversation id."
          return
        }
        if self.linkedBinding("chatgpt") == nil {
          let created = try await self.api.createBinding(
            projectId: project.id,
            clientId: "chatgpt",
            label: project.name,
            externalRef: external
          )
          _ = try await self.api.confirmBinding(created.id)
        }
      }
      try await self.loadProject(project.id)
      self.showConnectApplications = false
      self.notice = "Saved the native associations for this ContextBridge project. ChatGPT project, ChatGPT conversation, Cursor workspace, and Cursor Agent conversation remain distinct."
    }
  }

  func prepareConnectSheet() {
    chatgptProjectDraft = chatgptProjectName() ?? ""
    cursorFolderDraft = cursorFolderPath() ?? ""
    chatgptLinkDraft = ""
    showConnectApplications = true
  }
}
