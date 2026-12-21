import Foundation

struct HostCommandResult: Equatable {
  var output: String
  var timedOut: Bool
}

struct HostIntegrationSnapshot: Equatable {
  var processList: String
  var processListTimedOut: Bool
  var cursorConfigured: Bool
  var claudeConfigured: Bool
  var claudeInitialize: Bool
  var claudeToolsList: Bool
  var claudeLogDate: String?
}

enum HostProbe {
  static func processCommands(timeout: TimeInterval = 2) -> HostCommandResult {
    run(executable: "/bin/ps", arguments: ["-ax", "-o", "command="], timeout: timeout)
  }

  static func run(executable: String, arguments: [String], timeout: TimeInterval) -> HostCommandResult {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: executable)
    process.arguments = arguments
    let pipe = Pipe()
    process.standardOutput = pipe
    process.standardError = FileHandle.nullDevice
    let collected = NSMutableData()
    let lock = NSLock()
    let readerDone = DispatchSemaphore(value: 0)
    DispatchQueue.global(qos: .utility).async {
      let data = pipe.fileHandleForReading.readDataToEndOfFile()
      lock.lock()
      collected.append(data)
      lock.unlock()
      readerDone.signal()
    }
    do {
      try process.run()
    } catch {
      pipe.fileHandleForReading.closeFile()
      _ = readerDone.wait(timeout: .now() + 0.2)
      return HostCommandResult(output: "", timedOut: false)
    }
    let deadline = Date().addingTimeInterval(timeout)
    while process.isRunning && Date() < deadline {
      Thread.sleep(forTimeInterval: 0.02)
    }
    var timedOut = false
    if process.isRunning {
      timedOut = true
      process.terminate()
      let stopDeadline = Date().addingTimeInterval(0.4)
      while process.isRunning && Date() < stopDeadline {
        Thread.sleep(forTimeInterval: 0.02)
      }
      if process.isRunning {
        kill(process.processIdentifier, SIGKILL)
      }
    }
    _ = readerDone.wait(timeout: .now() + 1)
    lock.lock()
    let output = String(data: collected as Data, encoding: .utf8) ?? ""
    lock.unlock()
    return HostCommandResult(output: output, timedOut: timedOut)
  }

  static func integrationSnapshot(
    home: String,
    currentDirectory: String,
    projectRoots: [String],
    timeout: TimeInterval = 2
  ) -> HostIntegrationSnapshot {
    let processes = processCommands(timeout: timeout)
    let cursorConfigured = cursorMcpConfigured(
      home: home,
      currentDirectory: currentDirectory,
      projectRoots: projectRoots,
      processList: processes.output
    )
    let claudeConfigured = claudeMcpConfigured(home: home)
    let log = claudeMcpLog(home: home)
    return HostIntegrationSnapshot(
      processList: processes.output,
      processListTimedOut: processes.timedOut,
      cursorConfigured: cursorConfigured,
      claudeConfigured: claudeConfigured,
      claudeInitialize: log.initialize,
      claudeToolsList: log.toolsList,
      claudeLogDate: log.date
    )
  }

  static func commandContains(_ processList: String, needle: String) -> Bool {
    processList.contains(needle)
  }

  private static func cursorMcpConfigured(
    home: String,
    currentDirectory: String,
    projectRoots: [String],
    processList: String
  ) -> Bool {
    var candidates = [
      URL(fileURLWithPath: currentDirectory).appending(path: ".cursor/mcp.json"),
      URL(fileURLWithPath: home).appending(path: ".cursor/mcp.json"),
    ]
    for root in projectRoots where !root.isEmpty {
      candidates.append(URL(fileURLWithPath: root).appending(path: ".cursor/mcp.json"))
    }
    candidates.append(contentsOf: cursorWorkspaceMcpConfigs(home: home))
    for candidate in candidates {
      if cursorConfigHasContextBridge(candidate) { return true }
    }
    return commandContains(processList, needle: "cursor-mcp.env")
  }

  private static func cursorConfigHasContextBridge(_ url: URL) -> Bool {
    guard let data = try? Data(contentsOf: url),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let servers = json["mcpServers"] as? [String: Any],
          servers["contextbridge"] != nil
    else { return false }
    let raw = String(data: data, encoding: .utf8) ?? ""
    return !raw.contains("CONTEXTBRIDGE_MCP_TOKEN=")
  }

  private static func cursorWorkspaceMcpConfigs(home: String) -> [URL] {
    let storage = URL(fileURLWithPath: home)
      .appending(path: "Library/Application Support/Cursor/User/globalStorage/storage.json")
    guard let data = try? Data(contentsOf: storage),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    else { return [] }
    var folders: [String] = []
    if let backup = json["backupWorkspaces"] as? [String: Any],
       let items = backup["folders"] as? [[String: Any]] {
      for item in items {
        if let uri = item["folderUri"] as? String { folders.append(uri) }
      }
    }
    if let windows = json["windowsState"] as? [String: Any],
       let last = windows["lastActiveWindow"] as? [String: Any],
       let folder = last["folder"] as? String {
      folders.append(folder)
    }
    return folders.compactMap { folder in
      guard let root = fileURL(from: folder) else { return nil }
      return root.appending(path: ".cursor/mcp.json")
    }
  }

  private static func fileURL(from value: String) -> URL? {
    if value.hasPrefix("file:") {
      return URL(string: value)
    }
    if value.hasPrefix("/") {
      return URL(fileURLWithPath: value)
    }
    return nil
  }

  private static func claudeMcpConfigured(home: String) -> Bool {
    let url = URL(fileURLWithPath: home)
      .appending(path: "Library/Application Support/Claude/claude_desktop_config.json")
    guard let data = try? Data(contentsOf: url),
          let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
          let servers = json["mcpServers"] as? [String: Any],
          let entry = servers["contextbridge"] as? [String: Any],
          let command = entry["command"] as? String,
          command == "/opt/homebrew/bin/node",
          let args = entry["args"] as? [String],
          args.contains("mcp-stdio"),
          args.contains(where: { $0.hasSuffix("claude-desktop-mcp.env") })
    else { return false }
    let raw = String(data: data, encoding: .utf8) ?? ""
    return !raw.contains("CONTEXTBRIDGE_MCP_TOKEN=")
  }

  private static func claudeMcpLog(home: String) -> (initialize: Bool, toolsList: Bool, date: String?) {
    let url = URL(fileURLWithPath: home).appending(path: "Library/Logs/Claude/mcp.log")
    guard let text = try? String(contentsOf: url, encoding: .utf8) else { return (false, false, nil) }
    let lines = text.split(separator: "\n")
    let relevant = lines.filter { $0.contains("[contextbridge]") }
    let stamp = relevant.last.flatMap { line -> String? in
      let value = String(line.prefix(10))
      return value.count == 10 ? value : nil
    }
    return (
      relevant.contains { $0.contains("method=\"initialize\"") },
      relevant.contains { $0.contains("method=\"tools/list\"") },
      stamp
    )
  }
}
