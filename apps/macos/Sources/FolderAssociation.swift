import Foundation

enum FolderAssociation {
  static func title(_ path: String) -> String {
    URL(fileURLWithPath: path).lastPathComponent
  }

  static func label(_ path: String) -> String {
    let url = URL(fileURLWithPath: path)
    let name = url.lastPathComponent
    let parent = url.deletingLastPathComponent().lastPathComponent
    if parent.isEmpty || parent == "/" {
      return name
    }
    return "\(parent)/\(name)"
  }

  static func pickerStart(draft: String, stored: String?, remembered: String?) -> URL {
    let candidates = [draft, stored ?? "", remembered ?? ""]
    for candidate in candidates {
      let trimmed = candidate.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !trimmed.isEmpty else { continue }
      var isDirectory: ObjCBool = false
      if FileManager.default.fileExists(atPath: trimmed, isDirectory: &isDirectory) {
        let url = URL(fileURLWithPath: trimmed)
        return isDirectory.boolValue ? url : url.deletingLastPathComponent()
      }
    }
    return FileManager.default.homeDirectoryForCurrentUser
  }

  static func existingDirectory(_ path: String) -> Bool {
    var isDirectory: ObjCBool = false
    return FileManager.default.fileExists(atPath: path, isDirectory: &isDirectory) && isDirectory.boolValue
  }
}
