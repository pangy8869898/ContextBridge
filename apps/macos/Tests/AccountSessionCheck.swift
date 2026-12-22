import Foundation

@main
enum AccountSessionCheck {
  static func main() {
    precondition(AccountSessionClassifier.isAppleMenuLogout("Log Out Example"))
    precondition(!AccountSessionClassifier.isAppleMenuLogout("Log Out"))
    precondition(AccountSessionClassifier.isApplicationMenuLogOut("Log Out"))
    precondition(!AccountSessionClassifier.isApplicationMenuLogOut("Log Out Example"))
    precondition(AccountSessionClassifier.isAuthenticationRequiredLabel("Continue to sign in"))
    precondition(!AccountSessionClassifier.isSignInLabel("Ask ChatGPT"))
    precondition(!AccountSessionClassifier.isSignOutLabel("Settings…"))

    let signedIn = AccountSessionClassifier.classify(
      provider: "chatgpt",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: true,
        appMenuLogOut: true,
        signInControlVisible: false,
        authenticationRequiredVisible: false,
        signOutControlVisible: false,
        inspectionFailed: false
      )
    )
    precondition(signedIn.state == .signedIn)
    precondition(signedIn.evidenceType == "application_menu_log_out")
    precondition(signedIn.confidence == "high")

    let avatarOnly = AccountSessionClassifier.classify(
      provider: "chatgpt",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: true,
        appMenuLogOut: false,
        signInControlVisible: false,
        authenticationRequiredVisible: false,
        signOutControlVisible: false,
        inspectionFailed: false
      )
    )
    precondition(avatarOnly.state == .notVerified)

    let permission = AccountSessionClassifier.classify(
      provider: "cursor",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: false,
        appMenuLogOut: false,
        signInControlVisible: false,
        authenticationRequiredVisible: false,
        signOutControlVisible: false,
        inspectionFailed: false
      )
    )
    precondition(permission.state == .verificationUnavailable)

    let signedOut = AccountSessionClassifier.classify(
      provider: "claude",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: true,
        appMenuLogOut: false,
        signInControlVisible: true,
        authenticationRequiredVisible: false,
        signOutControlVisible: false,
        inspectionFailed: false
      )
    )
    precondition(signedOut.state == .signedOut)

    let required = AccountSessionClassifier.classify(
      provider: "chatgpt",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: true,
        appMenuLogOut: false,
        signInControlVisible: true,
        authenticationRequiredVisible: true,
        signOutControlVisible: false,
        inspectionFailed: false
      )
    )
    precondition(required.state == .authenticationRequired)

    let failed = AccountSessionClassifier.classify(
      provider: "cursor",
      observation: AccountSessionObservation(
        installed: true,
        running: true,
        accessibilityTrusted: true,
        appMenuLogOut: false,
        signInControlVisible: false,
        authenticationRequiredVisible: false,
        signOutControlVisible: false,
        inspectionFailed: true
      )
    )
    precondition(failed.state == .verificationFailed)
    print("account-session-ok")
  }
}
