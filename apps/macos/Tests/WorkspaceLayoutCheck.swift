import Foundation

@main
enum WorkspaceLayoutCheck {
  static func main() {
    var layout = WorkspaceLayout.default
    layout.normalize()
    precondition(layout.visibleApps == ["chatgpt", "cursor", "grok"])
    precondition(!layout.enabled.contains("claude-desktop"))

    layout.setEnabled("claude-desktop", true)
    precondition(layout.enabled.contains("claude-desktop"))
    layout.mode = .triple
    precondition(layout.visibleApps.count == 3)

    layout.mode = .single
    layout.focused = "cursor"
    precondition(layout.visibleApps == ["cursor"])

    layout.mode = .triple
    layout.focusMode = true
    layout.focused = "grok"
    precondition(layout.visibleApps == ["grok"])
    layout.focusMode = false
    layout.focused = nil

    layout.mode = .dual
    layout.focused = nil
    precondition(layout.visibleApps == ["chatgpt", "cursor"])

    layout.move("grok", before: "chatgpt")
    precondition(layout.order.first == "grok")

    layout.setEnabled("chatgpt", false)
    layout.setEnabled("cursor", false)
    layout.setEnabled("grok", false)
    layout.setEnabled("claude-desktop", false)
    precondition(layout.enabled == WorkspaceLayout.defaultEnabled)

    let defaults = UserDefaults(suiteName: "contextbridge.workspace.check")!
    defaults.removePersistentDomain(forName: "contextbridge.workspace.check")
    var stored = WorkspaceLayout.default
    stored.mode = .dual
    stored.split = 0.35
    WorkspaceStore.save(stored, to: defaults)
    let loaded = WorkspaceStore.load(from: defaults)
    precondition(loaded.mode == .dual)
    precondition(abs(loaded.split - 0.35) < 0.001)

    let frames = WindowArranger.tileFrames(count: 3, around: .zero)
    precondition(frames.count == 3)
    print("workspace-layout-ok")
  }
}
