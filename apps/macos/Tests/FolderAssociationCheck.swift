import Foundation

@main
enum FolderAssociationCheck {
  static func main() {
    let root = FileManager.default.temporaryDirectory.appendingPathComponent("contextbridge-folder-\(UUID().uuidString)")
    let folder = root.appendingPathComponent("cb-switch-a")
    try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    defer { try? FileManager.default.removeItem(at: root) }

    precondition(FolderAssociation.title(folder.path) == "cb-switch-a")
    precondition(FolderAssociation.label(folder.path) == "\(root.lastPathComponent)/cb-switch-a")
    precondition(FolderAssociation.existingDirectory(folder.path))
    precondition(!FolderAssociation.existingDirectory(folder.appendingPathComponent("missing").path))

    let fromDraft = FolderAssociation.pickerStart(draft: folder.path, stored: nil, remembered: nil)
    precondition(fromDraft.path == folder.path)

    let missing = FolderAssociation.pickerStart(draft: "", stored: "/no/such/contextbridge-folder", remembered: nil)
    precondition(missing.path == FileManager.default.homeDirectoryForCurrentUser.path)

    let fromRemembered = FolderAssociation.pickerStart(draft: "", stored: nil, remembered: root.path)
    precondition(fromRemembered.path == root.path)

    print("folder-association-ok")
  }
}
