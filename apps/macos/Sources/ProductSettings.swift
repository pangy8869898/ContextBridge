import Carbon
import SwiftUI

struct ProductSettings: View {
  @EnvironmentObject private var model: ContextModel
  @State private var tab = "General"

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Picker("Settings", selection: $tab) {
        Text("General").tag("General")
        Text("Keyboard Shortcuts").tag("Keyboard Shortcuts")
        Text("Permissions").tag("Permissions")
        Text("Privacy").tag("Privacy")
        Text("About").tag("About")
        Text("Advanced").tag("Advanced")
      }
      .pickerStyle(.segmented)
      .padding(16)
      Group {
        switch tab {
        case "Keyboard Shortcuts": ShortcutSettings()
        case "Permissions": PermissionSettings()
        case "Privacy": PrivacySettings()
        case "About": AboutSettings()
        case "Advanced": AdvancedSettings()
        default: GeneralSettings()
        }
      }
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
    .environmentObject(model)
    .frame(minWidth: 760, minHeight: 440)
  }
}

struct GeneralSettings: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      LabeledContent("Current project") {
        Text(model.selectedProject?.name ?? "None")
      }
      LabeledContent("Local memory") {
        Text(model.coreUp ? "Available" : "Unavailable")
      }
      Button("Recheck") { Task { await model.refresh() } }
      Text("ContextBridge starts the local store when the app opens. ChatGPT and Cursor stay in their own windows.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .formStyle(.grouped)
    .padding(16)
  }
}

struct ShortcutSettings: View {
  @State private var shortcutEpoch = 0
  @State private var recording: HotKeyAction?

  var body: some View {
    Form {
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
      Text("Shortcuts work while ContextBridge is in the menu bar. ContextBridge does not monitor other keystrokes.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .formStyle(.grouped)
    .padding(16)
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
  }
}

struct PermissionSettings: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      LabeledContent("Accessibility") {
        Text(model.accessibility == "trusted" ? "Granted" : "Required")
      }
      Text("Accessibility lets ContextBridge read a completed response and insert text into ChatGPT or Cursor. Clipboard transfer still works without it. ContextBridge never presses Send.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("If a rebuild replaced the app, remove the old ContextBridge entry in Accessibility, add this copy, turn it on, then recheck.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("Choosing a Cursor folder on the Desktop can ask macOS for Desktop folder access. ContextBridge does not grant that access itself.")
        .font(.caption)
        .foregroundStyle(.secondary)
      HStack {
        Button("Open Accessibility settings") { model.openAccessibilitySettings() }
        Button("Request permission") { model.recheckAccessibility(prompt: true) }
        Button("Recheck") { model.recheckAccessibility(prompt: false) }
      }
    }
    .formStyle(.grouped)
    .padding(16)
  }
}

struct PrivacySettings: View {
  var body: some View {
    Form {
      Text("Transfers read the latest completed response, or selected text, only when you run a transfer.")
      Text("The clipboard is read only when you start a transfer or save action.")
      Text("ContextBridge does not read provider cookies, account credentials, or private provider APIs.")
      Text("Copied is not inserted. Inserted is not submitted. Send is never pressed.")
    }
    .formStyle(.grouped)
    .padding(16)
  }
}

struct AboutSettings: View {
  var body: some View {
    Form {
      LabeledContent("Product") { Text(AppVersion.productName) }
      LabeledContent("Version") { Text(AppVersion.display) }
      LabeledContent("Bundle version") { Text(AppVersion.short) }
      LabeledContent("Build") { Text(AppVersion.build) }
      LabeledContent("Bundle identifier") { Text(AppVersion.bundleIdentifier) }
      Text(AppVersion.aboutLine)
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("ContextBridge connects native ChatGPT and Cursor. It does not replace those applications, and it never presses Send.")
        .font(.caption)
        .foregroundStyle(.secondary)
    }
    .formStyle(.grouped)
    .padding(16)
  }
}

struct AdvancedSettings: View {
  @EnvironmentObject private var model: ContextModel

  var body: some View {
    Form {
      LabeledContent("Core") { Text(model.coreUp ? "Listening" : "Unavailable") }
      Text(model.coreDetail)
        .font(.caption)
        .foregroundStyle(.secondary)
      Button("Recheck Core") { Task { await model.refresh() } }
      Text(model.diagnostics)
        .font(.caption)
        .foregroundStyle(.secondary)
      Text("MCP configuration stays in Cursor. This window does not edit application configuration.")
        .font(.caption)
        .foregroundStyle(.secondary)
      Button("Open management tools") {
        model.showAdvancedManage = true
        model.openMainWindow(area: "project")
      }
      Button("Open paused workspace experiments") {
        model.showWorkspaceExperiment = true
        model.openMainWindow(area: "project")
      }
      Text("Paused workspace experiments")
        .font(.caption)
        .foregroundStyle(.secondary)
      ForEach(["chatgpt", "cursor"], id: \.self) { clientId in
        if let app = desktopChatApps.first(where: { $0.id == clientId }) {
          Section(app.title) {
            ForEach(model.statusLines(for: app)) { line in
              LabeledContent(line.label) { Text(line.value) }
            }
          }
        }
      }
    }
    .formStyle(.grouped)
    .padding(16)
  }
}

func hotKeySpec(from press: KeyPress) -> HotKeySpec? {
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
