import Foundation
import UserNotifications

enum TransferFeedback {
  static func prepare() {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
  }

  static func post(_ message: String) {
    let content = UNMutableNotificationContent()
    content.title = "ContextBridge"
    content.body = String(message.prefix(180))
    let request = UNNotificationRequest(
      identifier: UUID().uuidString,
      content: content,
      trigger: nil
    )
    UNUserNotificationCenter.current().add(request)
  }
}
