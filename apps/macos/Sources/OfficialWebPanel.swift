import SwiftUI
import WebKit

struct OfficialWebPanel: NSViewRepresentable {
  let clientId: String
  var onURLChange: (String) -> Void

  func makeCoordinator() -> Coordinator {
    Coordinator(clientId: clientId, onURLChange: onURLChange)
  }

  func makeNSView(context: Context) -> WKWebView {
    let view = WebPanelRegistry.shared.webView(for: clientId)
    context.coordinator.attach(view)
    return view
  }

  func updateNSView(_ nsView: WKWebView, context: Context) {
    context.coordinator.onURLChange = onURLChange
    context.coordinator.attach(nsView)
  }

  final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
    let clientId: String
    var onURLChange: (String) -> Void
    private var urlObservation: NSKeyValueObservation?
    private var lastHref: String?

    init(clientId: String, onURLChange: @escaping (String) -> Void) {
      self.clientId = clientId
      self.onURLChange = onURLChange
    }

    func attach(_ webView: WKWebView) {
      webView.navigationDelegate = self
      webView.uiDelegate = self
      if urlObservation == nil {
        urlObservation = webView.observe(\.url, options: [.new]) { [weak self] view, _ in
          DispatchQueue.main.async { self?.notify(view.url?.absoluteString) }
        }
      }
      notify(webView.url?.absoluteString)
    }

    private func notify(_ href: String?) {
      guard let href, href != lastHref else { return }
      lastHref = href
      DispatchQueue.main.async { [weak self] in
        self?.onURLChange(href)
      }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
      notify(webView.url?.absoluteString)
    }

    func webView(
      _ webView: WKWebView,
      decidePolicyFor navigationAction: WKNavigationAction,
      decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
      guard let url = navigationAction.request.url else {
        decisionHandler(.cancel)
        return
      }
      if WebPanelStore.allowsNavigation(clientId: clientId, url: url) {
        decisionHandler(.allow)
      } else {
        decisionHandler(.cancel)
      }
    }

    func webView(
      _ webView: WKWebView,
      createWebViewWith configuration: WKWebViewConfiguration,
      for navigationAction: WKNavigationAction,
      windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
      if let url = navigationAction.request.url,
         WebPanelStore.allowsNavigation(clientId: clientId, url: url) {
        webView.load(URLRequest(url: url))
      }
      return nil
    }
  }
}

enum WebPageAdapter {
  static func snapshotScript(for clientId: String) -> String {
    switch clientId {
    case "chatgpt":
      return chatgptSnapshot
    case "grok":
      return grokSnapshot
    default:
      return "JSON.stringify({href: location.href, streaming: false, messages: []})"
    }
  }

  static func insertScript(text: String) -> String {
    let encoded = jsonString(text)
    return """
    (() => {
      const value = \(encoded);
      const candidates = [
        document.querySelector('#prompt-textarea'),
        document.querySelector('[data-testid="chat-input"] textarea'),
        document.querySelector('textarea'),
        document.querySelector('[contenteditable="true"]')
      ].filter(Boolean);
      const target = candidates[0];
      if (!target) return 'missing-composer';
      target.focus();
      if (target.isContentEditable) {
        const prefix = target.innerText || '';
        target.innerText = prefix ? prefix + '\\n' + value : value;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        return 'inserted';
      }
      const prefix = target.value || '';
      target.value = prefix ? prefix + '\\n' + value : value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
      return 'inserted';
    })()
    """
  }

  private static func jsonString(_ text: String) -> String {
    let data = try? JSONSerialization.data(withJSONObject: text, options: [])
    return String(data: data ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
  }

  private static let chatgptSnapshot = """
  (() => {
    const stop = document.querySelector('button[aria-label="Stop generating"], button[data-testid="stop-button"], button[aria-label="Stop"]');
    const nodes = Array.from(document.querySelectorAll('[data-message-author-role]'));
    const messages = nodes.map((node) => ({
      role: node.getAttribute('data-message-author-role') === 'user' ? 'user' : 'assistant',
      text: (node.innerText || '').trim()
    })).filter((item) => item.text.length > 0);
    return JSON.stringify({ href: location.href, streaming: !!stop, messages });
  })()
  """

  private static let grokSnapshot = """
  (() => {
    const stop = document.querySelector('button[data-testid="chat-stop"], button[data-testid="chat-stop-button"], button[aria-label="Stop"], button[aria-label="Stop generating"]');
    const nodes = Array.from(document.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"]'));
    const messages = nodes.map((node) => {
      const testId = node.getAttribute('data-testid') || '';
      return {
        role: testId === 'user-message' ? 'user' : 'assistant',
        text: (node.innerText || '').trim()
      };
    }).filter((item) => item.text.length > 0);
    return JSON.stringify({ href: location.href, streaming: !!stop, messages });
  })()
  """
}

struct WebPageSnapshot: Decodable {
  let href: String
  let streaming: Bool
  let messages: [WebPageMessage]
}

struct WebPageMessage: Decodable {
  let role: String
  let text: String
}
