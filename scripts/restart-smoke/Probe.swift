import AppKit

// 별도의 앱으로 전환한 뒤 jjcat이 포커스를 되찾지 않는지 확인한다.
if Bundle.main.bundleIdentifier?.hasSuffix(".other") == true {
    let app = NSApplication.shared
    app.setActivationPolicy(.regular)
    let window = NSWindow(contentRect: NSRect(x: 80, y: 80, width: 320, height: 100),
                          styleMask: [.titled], backing: .buffered, defer: false)
    window.title = "jjcat focus test"
    window.makeKeyAndOrderFront(nil)
    DispatchQueue.main.asyncAfter(deadline: .now() + 20) { app.terminate(nil) }
    app.run()
    exit(0)
}

let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let identifier = CommandLine.arguments[2]
let target = root.appendingPathComponent("jjcat.app")
let clock = ContinuousClock()
let expectedPath = target.resolvingSymlinksInPath().path

func instances(_ id: String) -> [NSRunningApplication] {
    NSRunningApplication.runningApplications(withBundleIdentifier: id).filter { !$0.isTerminated }
}

// LaunchServices와 파일 시스템이 같은 임시 폴더를 서로 다른 별칭으로 돌려줄 수 있다.
func atTarget(_ app: NSRunningApplication) -> Bool {
    app.bundleURL?.resolvingSymlinksInPath().path == expectedPath
}

func ownsFrontWindow(_ app: NSRunningApplication) -> Bool {
    guard NSWorkspace.shared.frontmostApplication?.processIdentifier == app.processIdentifier,
          let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements],
                                                    kCGNullWindowID) as? [[String: Any]]
    else { return false }
    let first = windows.first { ($0[kCGWindowLayer as String] as? Int) == 0 }
    return first?[kCGWindowOwnerPID as String] as? pid_t == app.processIdentifier
}

struct Failure: Error, CustomStringConvertible {
    let description: String
    init(_ message: String) { description = message }
}

func waitFor(_ message: String, seconds: Int = 15, _ condition: () -> Bool) throws {
    let end = clock.now + .seconds(seconds)
    while !condition() {
        if clock.now >= end { throw Failure(message) }
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.05))
    }
}

func launch(_ url: URL) throws {
    let process = Process()
    process.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    process.arguments = ["-n", url.path]
    try process.run()
    try waitFor("LaunchServices timed out", seconds: 5) { !process.isRunning }
    if process.terminationStatus != 0 { throw Failure("LaunchServices failed") }
}

func verify() throws {
    defer {
        for id in [identifier, identifier + ".other"] {
            for app in instances(id) { app.terminate() }
        }
    }
    try launch(target)
    try waitFor("initial jjcat did not come forward") {
        let apps = instances(identifier)
        return apps.count == 1 && atTarget(apps[0]) && ownsFrontWindow(apps[0])
    }
    guard let old = instances(identifier).first else { throw Failure("initial app vanished") }
    let files = FileManager.default
    try files.moveItem(at: target, to: root.appendingPathComponent("old.app"))
    try files.moveItem(at: root.appendingPathComponent("replacement.app"), to: target)

    try waitFor("original process did not exit after restart") { old.isTerminated }
    try waitFor("expected one replacement instance at the original path") {
        let apps = instances(identifier)
        return apps.count == 1 &&
            apps[0].processIdentifier != old.processIdentifier &&
            atTarget(apps[0])
    }
    guard let next = instances(identifier).first else { throw Failure("replacement vanished") }
    try waitFor("new process did not own the front window") { ownsFrontWindow(next) }
    func stable(_ app: NSRunningApplication, seconds: Int) throws {
        let end = clock.now + .seconds(seconds)
        while clock.now < end {
            RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.05))
            guard !next.isTerminated, instances(identifier).count == 1, ownsFrontWindow(app)
            else { throw Failure("unexpected instance or foreground change") }
        }
    }
    try stable(next, seconds: 1)
    try launch(root.appendingPathComponent("Other.app"))
    try waitFor("could not switch to the other application") {
        instances(identifier + ".other").first.map(ownsFrontWindow) == true
    }
    guard let other = instances(identifier + ".other").first else { throw Failure("other app exited") }
    try stable(other, seconds: 4)
}

do {
    try verify()
    try waitFor("test apps did not quit", seconds: 5) {
        instances(identifier).isEmpty && instances(identifier + ".other").isEmpty
    }
    print("macOS restart passed: new PID, single instance, front window, focus handoff")
} catch {
    for id in [identifier, identifier + ".other"] {
        for app in instances(id) { app.forceTerminate() }
    }
    try? waitFor("cleanup timed out", seconds: 3) {
        instances(identifier).isEmpty && instances(identifier + ".other").isEmpty
    }
    print("macOS restart failed: \(error)")
    exit(1)
}
