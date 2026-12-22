import Foundation

/// Single source of truth for the macOS application version.
/// Info.plist and the build script must match these values.
enum AppVersion {
  static let productName = "ContextBridge"
  static let display = "v0.1.0-alpha.5"
  static let short = "0.1.0"
  static let build = "5"
  static let bundleIdentifier = "dev.contextbridge.macos"

  static var windowTitle: String { "\(productName) \(display)" }

  static func isMainWindowTitle(_ title: String) -> Bool {
    title == windowTitle || title == productName
  }

  static var aboutLine: String {
    "\(productName) \(display). This alpha is not a release."
  }

  static func matchesBundle(_ bundle: Bundle = .main) -> Bool {
    let shortValue = bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String
    let buildValue = bundle.object(forInfoDictionaryKey: "CFBundleVersion") as? String
    let displayValue = bundle.object(forInfoDictionaryKey: "ContextBridgeDisplayVersion") as? String
    let identifier = bundle.bundleIdentifier
    return shortValue == short
      && buildValue == build
      && displayValue == display
      && identifier == bundleIdentifier
  }
}
