import Foundation

@main
struct HostProbeCheck {
  static func main() {
    let started = Date()
    let listing = HostProbe.run(
      executable: "/bin/sh",
      arguments: ["-c", "python3 -c 'import sys; sys.stdout.write(\"x\" * 200000)'"],
      timeout: 2
    )
    let listingSeconds = Date().timeIntervalSince(started)
    guard !listing.timedOut else { fail("large listing timed out") }
    guard listing.output.utf8.count == 200_000 else {
      fail("large listing was truncated: \(listing.output.utf8.count) bytes")
    }
    guard listingSeconds < 2 else { fail("large listing took \(listingSeconds)s") }

    let processes = HostProbe.processCommands(timeout: 2)
    guard !processes.timedOut else { fail("process listing timed out") }
    guard !processes.output.isEmpty else { fail("process listing returned no commands") }

    let floodStarted = Date()
    let flooded = HostProbe.run(
      executable: "/bin/sh",
      arguments: ["-c", "python3 -c 'import sys; sys.stdout.write(\"x\" * 200000); sys.stdout.flush()' ; sleep 5"],
      timeout: 0.4
    )
    let floodSeconds = Date().timeIntervalSince(floodStarted)
    guard flooded.timedOut else { fail("slow writer was not timed out") }
    guard flooded.output.utf8.count >= 200_000 else {
      fail("slow writer output was truncated: \(flooded.output.utf8.count) bytes")
    }
    guard floodSeconds < 2 else { fail("timeout path hung for \(floodSeconds)s") }

    let sleepStarted = Date()
    let slept = HostProbe.run(executable: "/bin/sleep", arguments: ["5"], timeout: 0.3)
    let sleepSeconds = Date().timeIntervalSince(sleepStarted)
    guard slept.timedOut else { fail("sleep was not timed out") }
    guard sleepSeconds < 2 else { fail("sleep timeout hung for \(sleepSeconds)s") }

    print("host-probe-ok")
  }

  static func fail(_ message: String) -> Never {
    fputs("host-probe-failed: \(message)\n", stderr)
    exit(1)
  }
}
