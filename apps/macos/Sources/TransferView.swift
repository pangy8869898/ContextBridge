import Carbon
import SwiftUI

struct TransferRoot: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    if model.showManage {
      ManageRoot()
    } else if model.showRecentTasks {
      RecentTasksView()
    } else if model.showWorkspaceExperiment {
      VStack(spacing: 0) {
        HStack {
          Button("Back to transfers") { model.showWorkspaceExperiment = false }
          Spacer()
          Text("Paused workspace experiment")
            .foregroundStyle(.secondary)
        }
        .padding(12)
        WorkspaceRoot()
      }
    } else {
      TransferView()
    }
  }
}

struct TransferView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var projectName = ""
  @State private var shortcutEpoch = 0
  @State private var recording: HotKeyAction?

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("ContextBridge")
        .font(.title2.weight(.semibold))
      Text("Send the latest ChatGPT response to Cursor, then return the Cursor report to that ChatGPT conversation. The original applications stay in their own windows.")
        .foregroundStyle(.secondary)

      HStack {
        Picker("Project", selection: $model.selectedProjectId) {
          Text("Select a project").tag(String?.none)
          ForEach(model.visibleProjects) { project in
            Text(project.name).tag(Optional(project.id))
          }
        }
        TextField("New project", text: $projectName)
          .textFieldStyle(.roundedBorder)
          .frame(width: 180)
        Button("Create") {
          let name = projectName
          projectName = ""
          Task { await model.createProject(name: name) }
        }
        .disabled(projectName.trimmingCharacters(in: .whitespaces).isEmpty)
      }

      HStack(spacing: 10) {
        Button("Send to Cursor") { Task { await model.sendToCursor() } }
          .disabled(model.selectedProjectId == nil)
        Button("Return to ChatGPT") { Task { await model.returnToChatGPT() } }
          .disabled(model.selectedProjectId == nil)
      }
      HStack(spacing: 10) {
        Button("Save to Project Memory") { Task { await model.saveSelectionToMemory() } }
          .disabled(model.selectedProjectId == nil)
        Button("Approve Task Result") { Task { await model.approveLatestTaskResult() } }
          .disabled(model.selectedProjectId == nil)
      }

      Text("Copied is not inserted. Inserted is not submitted. Send is never pressed.")
        .font(.caption)
        .foregroundStyle(.secondary)

      DisclosureGroup("Shortcuts") {
        ForEach(HotKeyAction.allCases) { action in
          HStack {
            Text(action.title)
            Spacer()
            Text(HotKeyCenter.shared.spec(for: action).label)
              .foregroundStyle(.secondary)
            Button(recording == action ? "Press keys" : "Change") {
              recording = action
            }
          }
        }
        Text("Shortcuts use RegisterEventHotKey. ContextBridge does not monitor other keystrokes or the clipboard.")
          .font(.caption)
          .foregroundStyle(.secondary)
      }
      .id(shortcutEpoch)
      .focusable()
      .onKeyPress { press in
        guard let action = recording else { return .ignored }
        guard let spec = hotKeySpec(from: press) else { return .handled }
        HotKeyCenter.shared.setSpec(spec, for: action)
        recording = nil
        shortcutEpoch += 1
        return .handled
      }

      if !model.notice.isEmpty {
        Text(model.notice)
          .font(.callout)
      }

      Spacer()

      HStack {
        Button("Recent Tasks") {
          model.showRecentTasks = true
          Task { await model.loadRecentTasks() }
        }
        Button("Manage memory and sessions") { model.showManage = true }
        Button("Paused workspace experiments") { model.showWorkspaceExperiment = true }
        Spacer()
        Text(model.coreUp ? "Core listening" : "Core unavailable")
          .foregroundStyle(.secondary)
      }
      .font(.caption)
    }
    .padding(24)
    .frame(minWidth: 720, minHeight: 360)
    .task { await model.refresh() }
    .onChange(of: model.selectedProjectId) { _, id in
      guard let id else { return }
      Task { try? await model.loadProject(id) }
    }
  }
}

struct RecentTasksView: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack {
        Button("Back to transfers") { model.showRecentTasks = false }
        Spacer()
        Text("Recent Tasks")
          .foregroundStyle(.secondary)
      }
      if model.recentTasks.isEmpty {
        Text("No tasks for this project yet.")
          .foregroundStyle(.secondary)
      } else {
        List(model.recentTasks) { task in
          VStack(alignment: .leading, spacing: 4) {
            Text("\(task.sourceClient) → \(task.destinationClient) · \(task.lifecycle ?? task.status)")
            Text(task.text)
              .lineLimit(3)
              .foregroundStyle(.secondary)
            if task.conversationCheck == "content_fallback" {
              Text("Conversation check used a content fallback, not a thread id.")
                .font(.caption)
                .foregroundStyle(.secondary)
            }
            if task.lifecycle != "completed" && task.lifecycle != "cancelled" {
              Button("Cancel task") { Task { await model.cancelTask(task.id) } }
            }
          }
          .padding(.vertical, 4)
        }
      }
    }
    .padding(24)
    .frame(minWidth: 720, minHeight: 360)
    .task { await model.loadRecentTasks() }
  }
}

private func hotKeySpec(from press: KeyPress) -> HotKeySpec? {
  var modifiers: UInt32 = 0
  if press.modifiers.contains(.control) { modifiers |= UInt32(controlKey) }
  if press.modifiers.contains(.option) { modifiers |= UInt32(optionKey) }
  if press.modifiers.contains(.shift) { modifiers |= UInt32(shiftKey) }
  if press.modifiers.contains(.command) { modifiers |= UInt32(cmdKey) }
  guard modifiers != 0 else { return nil }
  let key: UInt32?
  switch press.key {
  case .leftArrow: key = UInt32(kVK_LeftArrow)
  case .rightArrow: key = UInt32(kVK_RightArrow)
  case KeyEquivalent("s"): key = UInt32(kVK_ANSI_S)
  case KeyEquivalent("p"): key = UInt32(kVK_ANSI_P)
  case KeyEquivalent("c"): key = UInt32(kVK_ANSI_C)
  case KeyEquivalent("g"): key = UInt32(kVK_ANSI_G)
  case KeyEquivalent("m"): key = UInt32(kVK_ANSI_M)
  case KeyEquivalent("j"): key = UInt32(kVK_ANSI_J)
  case KeyEquivalent("l"): key = UInt32(kVK_ANSI_L)
  case KeyEquivalent("r"): key = UInt32(kVK_ANSI_R)
  default: key = nil
  }
  guard let key else { return nil }
  return HotKeySpec(key: key, modifiers: modifiers)
}
