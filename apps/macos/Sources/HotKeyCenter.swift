import AppKit
import Carbon
import Foundation

struct HotKeySpec: Equatable {
  var key: UInt32
  var modifiers: UInt32

  var label: String {
    var parts: [String] = []
    if modifiers & UInt32(controlKey) != 0 { parts.append("Control") }
    if modifiers & UInt32(optionKey) != 0 { parts.append("Option") }
    if modifiers & UInt32(shiftKey) != 0 { parts.append("Shift") }
    if modifiers & UInt32(cmdKey) != 0 { parts.append("Command") }
    parts.append(Self.keyName(key))
    return parts.joined(separator: "-")
  }

  static func keyName(_ key: UInt32) -> String {
    switch Int(key) {
    case kVK_RightArrow: return "Right"
    case kVK_LeftArrow: return "Left"
    case kVK_ANSI_S: return "S"
    case kVK_ANSI_P: return "P"
    case kVK_ANSI_C: return "C"
    case kVK_ANSI_G: return "G"
    case kVK_ANSI_M: return "M"
    case kVK_ANSI_J: return "J"
    case kVK_ANSI_L: return "L"
    case kVK_ANSI_R: return "R"
    default: return "Key\(key)"
    }
  }
}

enum HotKeyAction: UInt32, CaseIterable, Identifiable {
  case sendToCursor = 1
  case sendToChatGPT = 2
  case saveMemory = 3
  case selectProject = 4
  case sendLatest = 5
  case returnResult = 6

  var id: UInt32 { rawValue }

  var title: String {
    switch self {
    case .sendToCursor: return "Send to Cursor"
    case .sendToChatGPT: return "Send to ChatGPT"
    case .saveMemory: return "Save to Project Memory"
    case .selectProject: return "Current Project"
    case .sendLatest: return "Send Latest Response"
    case .returnResult: return "Return Task Result"
    }
  }

  var defaultsKey: String { "hotkey.\(rawValue)" }

  var fallback: HotKeySpec {
    let modifiers = UInt32(controlKey | optionKey | cmdKey)
    switch self {
    case .sendToCursor: return HotKeySpec(key: UInt32(kVK_RightArrow), modifiers: modifiers)
    case .sendToChatGPT: return HotKeySpec(key: UInt32(kVK_LeftArrow), modifiers: modifiers)
    case .saveMemory: return HotKeySpec(key: UInt32(kVK_ANSI_S), modifiers: modifiers)
    case .selectProject: return HotKeySpec(key: UInt32(kVK_ANSI_P), modifiers: modifiers)
    case .sendLatest: return HotKeySpec(key: UInt32(kVK_ANSI_L), modifiers: modifiers)
    case .returnResult: return HotKeySpec(key: UInt32(kVK_ANSI_R), modifiers: modifiers)
    }
  }
}

final class HotKeyCenter {
  static let shared = HotKeyCenter()
  private var refs: [EventHotKeyRef] = []
  private weak var model: ContextModel?
  private var handler: EventHandlerRef?

  func spec(for action: HotKeyAction) -> HotKeySpec {
    let stored = UserDefaults.standard.string(forKey: action.defaultsKey)
    guard let stored else { return action.fallback }
    let parts = stored.split(separator: ":")
    guard parts.count == 2, let key = UInt32(parts[0]), let modifiers = UInt32(parts[1]) else {
      return action.fallback
    }
    return HotKeySpec(key: key, modifiers: modifiers)
  }

  func setSpec(_ spec: HotKeySpec, for action: HotKeyAction) {
    UserDefaults.standard.set("\(spec.key):\(spec.modifiers)", forKey: action.defaultsKey)
    reinstall()
  }

  func install(model: ContextModel) {
    self.model = model
    if handler == nil {
      var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
      InstallEventHandler(GetApplicationEventTarget(), { _, event, userData in
        guard let userData else { return noErr }
        let center = Unmanaged<HotKeyCenter>.fromOpaque(userData).takeUnretainedValue()
        var hotKeyID = EventHotKeyID()
        GetEventParameter(
          event,
          EventParamName(kEventParamDirectObject),
          EventParamType(typeEventHotKeyID),
          nil,
          MemoryLayout<EventHotKeyID>.size,
          nil,
          &hotKeyID
        )
        center.handle(hotKeyID.id)
        return noErr
      }, 1, &spec, Unmanaged.passUnretained(self).toOpaque(), &handler)
    }
    reinstall()
  }

  private func reinstall() {
    for ref in refs { UnregisterEventHotKey(ref) }
    refs.removeAll()
    for action in HotKeyAction.allCases {
      register(id: action.rawValue, spec: spec(for: action))
    }
  }

  private func register(id: UInt32, spec: HotKeySpec) {
    var ref: EventHotKeyRef?
    let hotKeyID = EventHotKeyID(signature: OSType(0x4342484B), id: id)
    RegisterEventHotKey(spec.key, spec.modifiers, hotKeyID, GetApplicationEventTarget(), 0, &ref)
    if let ref { refs.append(ref) }
  }

  private func handle(_ id: UInt32) {
    Task { @MainActor in
      guard let model else { return }
      switch HotKeyAction(rawValue: id) {
      case .sendToCursor: await model.sendToCursor()
      case .sendToChatGPT: await model.sendToChatGPT()
      case .saveMemory: await model.saveSelectionToMemory()
      case .selectProject:
        NSApp.activate(ignoringOtherApps: true)
        NSApp.windows.first { $0.canBecomeMain }?.makeKeyAndOrderFront(nil)
        model.showManage = false
        model.showWorkspaceExperiment = false
        let name = model.selectedProject?.name ?? "none"
        model.notice = "Current project: \(name). Select another project in this window if needed."
      case .sendLatest: await model.sendLatestResponse()
      case .returnResult: await model.returnTaskResult()
      case nil:
        break
      }
    }
  }
}
