import Foundation

enum WorkspaceLayoutMode: String, Codable, CaseIterable {
  case single
  case dual
  case triple
}

struct WorkspaceLayout: Equatable, Codable {
  var enabled: [String]
  var order: [String]
  var mode: WorkspaceLayoutMode
  var focused: String?
  var focusMode: Bool
  var split: Double

  static let knownApps = ["chatgpt", "cursor", "grok", "claude-desktop"]
  static let defaultEnabled = ["chatgpt", "cursor", "grok"]

  static var `default`: WorkspaceLayout {
    WorkspaceLayout(
      enabled: defaultEnabled,
      order: knownApps,
      mode: .triple,
      focused: nil,
      focusMode: false,
      split: 0.5
    )
  }

  var visibleApps: [String] {
    let enabledSet = Set(enabled)
    let ordered = order.filter { enabledSet.contains($0) && Self.knownApps.contains($0) }
    let missing = enabled.filter { Self.knownApps.contains($0) && !ordered.contains($0) }
    let apps = ordered + missing
    if focusMode, let focused, apps.contains(focused) {
      return [focused]
    }
    if mode == .single {
      if let focused, apps.contains(focused) { return [focused] }
      return Array(apps.prefix(1))
    }
    if mode == .dual { return Array(apps.prefix(2)) }
    return Array(apps.prefix(3))
  }

  mutating func normalize() {
    enabled = enabled.filter { Self.knownApps.contains($0) }
    if enabled.isEmpty { enabled = Self.defaultEnabled }
    var seen = Set<String>()
    order = (order + Self.knownApps).filter { seen.insert($0).inserted && Self.knownApps.contains($0) }
    if let focused, !enabled.contains(focused) {
      self.focused = nil
      focusMode = false
    }
    if split < 0.2 { split = 0.2 }
    if split > 0.8 { split = 0.8 }
    let count = enabled.count
    if mode == .triple && count < 3 { mode = count == 1 ? .single : .dual }
    if mode == .dual && count < 2 { mode = .single }
  }

  mutating func setEnabled(_ id: String, _ on: Bool) {
    guard Self.knownApps.contains(id) else { return }
    if on {
      if !enabled.contains(id) { enabled.append(id) }
    } else {
      enabled.removeAll { $0 == id }
    }
    normalize()
  }

  mutating func move(_ id: String, before target: String) {
    guard id != target, order.contains(id), order.contains(target) else { return }
    order.removeAll { $0 == id }
    if let index = order.firstIndex(of: target) {
      order.insert(id, at: index)
    } else {
      order.append(id)
    }
    normalize()
  }
}

enum WorkspaceStore {
  static let key = "contextbridge.workspace.layout"

  static func load(from defaults: UserDefaults = .standard) -> WorkspaceLayout {
    guard let data = defaults.data(forKey: key),
          var layout = try? JSONDecoder().decode(WorkspaceLayout.self, from: data) else {
      return .default
    }
    layout.normalize()
    return layout
  }

  static func save(_ layout: WorkspaceLayout, to defaults: UserDefaults = .standard) {
    var copy = layout
    copy.normalize()
    if let data = try? JSONEncoder().encode(copy) {
      defaults.set(data, forKey: key)
    }
  }
}
