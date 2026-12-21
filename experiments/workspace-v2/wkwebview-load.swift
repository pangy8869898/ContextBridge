import AppKit
import Foundation
import WebKit

final class Probe: NSObject, WKNavigationDelegate {
  let webView: WKWebView
  let label: String
  let done: (String) -> Void
  private var finished = false

  init(label: String, dataStore: WKWebsiteDataStore, done: @escaping (String) -> Void) {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = dataStore
    self.webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 800, height: 600), configuration: config)
    self.label = label
    self.done = done
    super.init()
    webView.navigationDelegate = self
  }

  func load(_ raw: String) {
    guard let url = URL(string: raw) else {
      finish("\(label) invalid-url")
      return
    }
    webView.load(URLRequest(url: url, timeoutInterval: 20))
    DispatchQueue.main.asyncAfter(deadline: .now() + 18) { [weak self] in
      self?.finish("\(self?.label ?? "page") timeout url=\(self?.webView.url?.absoluteString ?? "")")
    }
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    let url = webView.url?.absoluteString ?? ""
    let title = webView.title ?? ""
    finish("\(label) loaded url=\(url) title=\(title) cookies-read=no send-pressed=no")
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    finish("\(label) failed \(error.localizedDescription)")
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
    finish("\(label) failed \(error.localizedDescription)")
  }

  private func finish(_ line: String) {
    if finished { return }
    finished = true
    done(line)
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)

let store = WKWebsiteDataStore.nonPersistent()
var remaining = 2
var lines: [String] = []

func record(_ line: String) {
  lines.append(line)
  remaining -= 1
  if remaining == 0 {
    print(lines.joined(separator: "\n"))
    exit(0)
  }
}

let chatgpt = Probe(label: "chatgpt", dataStore: store, done: record)
let grok = Probe(label: "grok", dataStore: store, done: record)
chatgpt.load("https://chatgpt.com/")
grok.load("https://grok.com/")
app.run()
