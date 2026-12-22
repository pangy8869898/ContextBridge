import Foundation

@main
enum AppVersionCheck {
  static func main() {
    precondition(AppVersion.productName == "ContextBridge")
    precondition(AppVersion.display == "v0.1.0-alpha.7")
    precondition(AppVersion.short == "0.1.0")
    precondition(AppVersion.build == "7")
    precondition(AppVersion.bundleIdentifier == "dev.contextbridge.macos")
    precondition(AppVersion.windowTitle == "ContextBridge v0.1.0-alpha.7")
    precondition(AppVersion.aboutLine.contains("not a release"))
    print("app-version-ok")
  }
}
