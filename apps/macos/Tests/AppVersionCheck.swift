import Foundation

@main
enum AppVersionCheck {
  static func main() {
    precondition(AppVersion.productName == "ContextBridge")
    precondition(AppVersion.display == "v0.1.0-alpha.8")
    precondition(AppVersion.short == "0.1.0")
    precondition(AppVersion.build == "8")
    precondition(AppVersion.bundleIdentifier == "dev.contextbridge.macos")
    precondition(AppVersion.windowTitle == "ContextBridge v0.1.0-alpha.8")
    precondition(AppVersion.aboutLine.contains("not a release"))
    print("app-version-ok")
  }
}
