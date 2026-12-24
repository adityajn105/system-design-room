import AppKit
import Foundation

// Keep the existing browser origin so microphone permission and IndexedDB history survive upgrades.
@MainActor
final class DesignRoom: NSObject, NSApplicationDelegate {
    let home = URL(string: "http://127.0.0.1:4637/")!
    var child: Process?
    var ready = false
    var stopping = false
    var showWhenReady = !CommandLine.arguments.contains("--serve-only")

    func applicationDidFinishLaunching(_ notification: Notification) {
        let menu = NSMenu()
        let section = NSMenuItem()
        let actions = NSMenu(title: "Design Room")
        let open = actions.addItem(withTitle: "Open Design Room", action: #selector(openRoom), keyEquivalent: "o")
        open.target = self
        actions.addItem(.separator())
        actions.addItem(withTitle: "Quit Design Room", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        section.submenu = actions
        menu.addItem(section)
        NSApp.mainMenu = menu
        Task { await start() }
    }

    func running() async -> Bool {
        var request = URLRequest(url: home.appendingPathComponent("api/health"))
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 1
        guard let (data, _) = try? await URLSession.shared.data(for: request),
              let status = try? JSONSerialization.jsonObject(with: data) as? [String: String]
        else { return false }
        return status["app"] == "Design Room"
    }

    func start() async {
        if !(await running()) {
            let server = Process()
            let folder = Bundle.main.resourceURL!.appendingPathComponent("room")
            server.currentDirectoryURL = folder
            server.executableURL = URL(fileURLWithPath: "/usr/bin/env")
            server.arguments = ["node", "server.mjs"]
            var env = ProcessInfo.processInfo.environment
            env["PORT"] = "4637"
            env["PATH"] = NSHomeDirectory() + "/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
            server.environment = env
            server.standardInput = FileHandle.nullDevice
            server.standardOutput = FileHandle.nullDevice
            server.standardError = FileHandle.nullDevice
            do { try server.run() } catch { fail("Could not start the local server. " + error.localizedDescription); return }
            child = server
            var healthy = false
            for _ in 0..<100 {
                if await running() { healthy = true; break }
                if !server.isRunning { break }
                try? await Task.sleep(nanoseconds: 150_000_000)
            }
            guard healthy else {
                fail("Check that Node.js is installed and port 4637 is free. Quit any older Design Room server and open the app again.")
                return
            }
            server.terminationHandler = { [weak self] _ in
                Task { @MainActor in
                    guard let self, !self.stopping else { return }
                    self.fail("The local server stopped. Reopen Design Room to resume your session.")
                }
            }
        }
        ready = true
        if showWhenReady { openRoom() }
    }

    func fail(_ message: String) {
        guard !stopping else { return }
        let alert = NSAlert()
        alert.messageText = "Design Room is unavailable"
        alert.informativeText = message
        alert.runModal()
        NSApp.terminate(nil)
    }

    @objc func openRoom() {
        if ready { NSWorkspace.shared.open(home) } else { showWhenReady = true }
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        openRoom()
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        stopping = true
        if let child, child.isRunning { child.terminate() }
    }
}

@main
struct Launcher {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = DesignRoom()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}
