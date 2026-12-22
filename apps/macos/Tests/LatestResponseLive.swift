import AppKit
import ApplicationServices
import CryptoKit
import Foundation

/// Live capture of the latest completed ChatGPT and Cursor responses, then
/// verified insertion both ways. Restores each composer. Never presses Send.

@main
enum LatestResponseLive {
  static func main() {
    guard CommandLine.arguments.contains("--live") else {
      fputs("latest-response-live: pass --live to run against ChatGPT and Cursor\n", stderr)
      exit(2)
    }
    guard AXIsProcessTrusted() else {
      fail("Accessibility is not trusted for this live check.")
    }
    setbuf(stdout, nil)
    setbuf(stderr, nil)

    let chatgptBefore = ComposerInsertion.readComposer(destination: .chatgpt) ?? ""
    let cursorBefore = ComposerInsertion.readComposer(destination: .cursor) ?? ""

    guard let chatgptReply = LatestResponse.capture(from: .chatgpt), !chatgptReply.isEmpty else {
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("The latest completed ChatGPT response could not be captured. \(LatestResponse.lastFailure)")
    }
    print("chatgpt-latest-chars \(chatgptReply.count)")
    print("chatgpt-latest-sha \(sha256(chatgptReply).prefix(12))")

    switch ComposerInsertion.insert(destination: .cursor, text: chatgptReply) {
    case .inserted:
      print("chatgpt-to-cursor-inserted")
    case .refused(let reason):
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("ChatGPT to Cursor insertion was refused: \(reason)")
    }
    guard let cursorObserved = ComposerInsertion.readComposer(destination: .cursor),
          cursorObserved.contains(chatgptReply) || ComposerDraft.matchesReadback(expected: chatgptReply, observed: cursorObserved)
    else {
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("Cursor composer readback did not contain the ChatGPT response.")
    }

    guard let cursorReport = LatestResponse.capture(from: .cursor), !cursorReport.isEmpty else {
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("The latest completed Cursor report could not be captured. \(LatestResponse.lastFailure)")
    }
    print("cursor-latest-chars \(cursorReport.count)")
    print("cursor-latest-sha \(sha256(cursorReport).prefix(12))")

    guard LatestResponse.conversationContains(chatgptReply, destination: .chatgpt) else {
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("The originating ChatGPT conversation did not still show the captured response. \(LatestResponse.lastFailure)")
    }
    print("originating-chatgpt-conversation-visible")

    switch ComposerInsertion.insert(destination: .chatgpt, text: cursorReport) {
    case .inserted:
      print("cursor-to-chatgpt-inserted")
    case .refused(let reason):
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("Cursor to ChatGPT insertion was refused: \(reason)")
    }
    guard let chatgptObserved = ComposerInsertion.readComposer(destination: .chatgpt),
          chatgptObserved.contains(cursorReport) || ComposerDraft.matchesReadback(expected: cursorReport, observed: chatgptObserved)
    else {
      restore(chatgptBefore, destination: .chatgpt)
      restore(cursorBefore, destination: .cursor)
      fail("ChatGPT composer readback did not contain the Cursor report.")
    }

    restore(chatgptBefore, destination: .chatgpt)
    restore(cursorBefore, destination: .cursor)
    print("latest-response-live-ok")
  }

  private static func restore(_ original: String, destination: ComposerDestination) {
    let bundleIds = destination == .chatgpt ? ComposerInsertion.chatgptBundles : ComposerInsertion.cursorBundles
    ComposerInsertion.activateForCapture(bundleIds: bundleIds)
    guard let app = NSWorkspace.shared.runningApplications.first(where: { bundleIds.contains($0.bundleIdentifier ?? "") }) else {
      return
    }
    let axApp = AXUIElementCreateApplication(app.processIdentifier)
    AXSupport.prepare(axApp)
    if destination == .cursor {
      _ = AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
    }
    var focused: AnyObject?
    if AXUIElementCopyAttributeValue(axApp, kAXFocusedUIElementAttribute as CFString, &focused) == .success,
       let focused
    {
      let element = focused as! AXUIElement
      if ComposerInsertion.isComposer(element, destination: destination) {
        _ = AXUIElementSetAttributeValue(element, kAXValueAttribute as CFString, original as CFTypeRef)
        return
      }
    }
    for window in AXSupport.windows(axApp) {
      if restoreIn(window, original: original, destination: destination, depth: 0, seen: 0) { return }
    }
  }

  private static func restoreIn(
    _ element: AXUIElement,
    original: String,
    destination: ComposerDestination,
    depth: Int,
    seen: Int
  ) -> Bool {
    if depth > AXSupport.maxDepth || seen > AXSupport.maxNodes { return false }
    if ComposerInsertion.isComposer(element, destination: destination) {
      _ = AXUIElementSetAttributeValue(element, kAXValueAttribute as CFString, original as CFTypeRef)
      return true
    }
    var next = seen + 1
    for child in AXSupport.children(element) {
      if restoreIn(child, original: original, destination: destination, depth: depth + 1, seen: next) {
        return true
      }
      next += 1
    }
    return false
  }

  private static func sha256(_ text: String) -> String {
    SHA256.hash(data: Data(text.utf8)).map { String(format: "%02x", $0) }.joined()
  }

  private static func fail(_ message: String) -> Never {
    fputs("latest-response-live-failed: \(message)\n", stderr)
    exit(1)
  }
}
