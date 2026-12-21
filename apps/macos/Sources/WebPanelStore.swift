import Foundation
import WebKit

enum WebPanelStore {
  static func dataStore(for clientId: String) -> WKWebsiteDataStore {
    let key = "contextbridge.webstore.\(clientId)"
    let identifier: UUID
    if let raw = UserDefaults.standard.string(forKey: key), let parsed = UUID(uuidString: raw) {
      identifier = parsed
    } else {
      identifier = UUID()
      UserDefaults.standard.set(identifier.uuidString, forKey: key)
    }
    return WKWebsiteDataStore(forIdentifier: identifier)
  }

  static func homeURL(for clientId: String) -> URL? {
    switch clientId {
    case "chatgpt":
      return URL(string: "https://chatgpt.com/")
    case "grok":
      return URL(string: "https://grok.com/")
    default:
      return nil
    }
  }

  static func allowsNavigation(clientId: String, url: URL) -> Bool {
    guard let host = url.host?.lowercased() else { return url.scheme == "about" }
    let loginHosts = [
      "accounts.google.com",
      "appleid.apple.com",
      "login.microsoftonline.com",
      "login.live.com",
    ]
    if loginHosts.contains(host) { return true }
    switch clientId {
    case "chatgpt":
      return host == "chatgpt.com"
        || host == "chat.openai.com"
        || host.hasSuffix(".openai.com")
        || host == "openai.com"
    case "grok":
      return host == "grok.com"
        || host.hasSuffix(".grok.com")
        || host == "x.com"
        || host.hasSuffix(".x.com")
        || host == "twitter.com"
        || host == "x.ai"
        || host.hasSuffix(".x.ai")
    default:
      return false
    }
  }
}

@MainActor
final class WebPanelRegistry {
  static let shared = WebPanelRegistry()
  private var views: [String: WKWebView] = [:]

  func webView(for clientId: String) -> WKWebView {
    if let existing = views[clientId] { return existing }
    let config = WKWebViewConfiguration()
    config.websiteDataStore = WebPanelStore.dataStore(for: clientId)
    config.preferences.isElementFullscreenEnabled = true
    let view = WKWebView(frame: .zero, configuration: config)
    view.allowsBackForwardNavigationGestures = true
    if let home = WebPanelStore.homeURL(for: clientId) {
      view.load(URLRequest(url: home))
    }
    views[clientId] = view
    return view
  }
}
