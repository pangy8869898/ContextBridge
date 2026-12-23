import SwiftUI

struct OnboardingView: View {
  @EnvironmentObject private var model: ContextModel
  @State private var step = 1

  var body: some View {
    VStack(alignment: .leading, spacing: 18) {
      Text(title)
        .font(.title.weight(.semibold))
      Text(detail)
        .foregroundStyle(.secondary)
      if step == 2 {
        accountSummary
      }
      if step == 3 {
        capabilitySummary
      }
      if step == 4 {
        permissionSummary
      }
      Spacer()
      HStack {
        if step > 1 {
          Button("Back") { step -= 1 }
        }
        Spacer()
        if step < 7 {
          Button(step == 5 ? "Create first project" : "Continue") { advance() }
            .keyboardShortcut(.defaultAction)
        } else {
          Button("Begin working") { finish() }
            .keyboardShortcut(.defaultAction)
        }
      }
    }
    .padding(28)
    .frame(width: 520, height: 420)
  }

  private var title: String {
    switch step {
    case 1: return "Welcome to ContextBridge"
    case 2: return "Connect existing AI accounts or native applications"
    case 3: return "Available capabilities"
    case 4: return "System permissions"
    case 5: return "Create the first project"
    case 6: return "Associate native AI environments"
    default: return "Begin working"
    }
  }

  private var detail: String {
    switch step {
    case 1:
      return "ContextBridge keeps your existing AI applications, subscriptions, and local project memory. It does not replace those applications."
    case 2:
      return "Official third-party account authentication is unavailable today. Connect ChatGPT and Cursor as native applications. A running application is not a signed-in account."
    case 3:
      return "ChatGPT and Cursor can be opened, associated with a project, and used for user-triggered transfers. Cursor can read shared memory through MCP after you enable it. Account identity and subscription details are not available."
    case 4:
      return "Accessibility is requested only for reading and inserting text in ChatGPT and Cursor. Clipboard import and project memory do not need it."
    case 5:
      return "Create a ContextBridge project. This is separate from one-time account and permission setup."
    case 6:
      return "Associate a ChatGPT project name, an optional conversation link, and a Cursor folder. Those associations stay on this project."
    default:
      return "Open a project, work in ChatGPT or Cursor, and transfer when you choose. Send is never pressed."
    }
  }

  private var accountSummary: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("ChatGPT account session: \(model.accountSession(for: "chatgpt").display)")
      Text("Cursor account session: \(model.accountSession(for: "cursor").display)")
      Text("ChatGPT application: \(NativePresence.isRunning(.chatgpt) ? "Running" : (NativePresence.isInstalled(.chatgpt) ? "Installed" : "Not installed"))")
      Text("Cursor application: \(NativePresence.isRunning(.cursor) ? "Running" : (NativePresence.isInstalled(.cursor) ? "Installed" : "Not installed"))")
    }
    .font(.callout)
  }

  private var capabilitySummary: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text("Native application connection: Available when the application is installed")
      Text("Project association: User-assisted")
      Text("Conversation association: User-assisted for ChatGPT, Unsupported for Cursor")
      Text("Shared memory: Available locally")
    }
    .font(.callout)
  }

  private var permissionSummary: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(model.accessibility == "trusted" ? "Accessibility granted" : "Permission required")
      HStack {
        Button("Manage Permissions") { model.openAccessibilitySettings() }
        Button("Recheck") { model.recheckAccessibility(prompt: false) }
      }
    }
  }

  private func advance() {
    if step == 5 {
      model.projectDraftName = ""
      model.cursorFolderDraft = ""
      model.showCreateProject = true
    }
    if step == 6 {
      model.prepareConnectSheet()
    }
    step += 1
  }

  private func finish() {
    model.completeOnboarding()
  }
}
