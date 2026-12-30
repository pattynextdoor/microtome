import AppKit
import WebKit

@main @MainActor
struct Verify {
    struct Failure: Error { let reason: String }

    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.accessory)
        Task {
            do {
                try await run()
                print("Native reader checks passed")
                exit(0)
            } catch {
                print("Native reader check failed: \(error)")
                exit(1)
            }
        }
        app.run()
    }

    static func check(_ ok: Bool, _ reason: String) throws {
        if !ok { throw Failure(reason: reason) }
    }

    static func wait(for event: String, until ready: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(8)
        while !ready() {
            try check(ContinuousClock.now < deadline, "Timed out waiting for \(event)")
            try await Task.sleep(for: .milliseconds(20))
        }
    }

    static func run() async throws {
        let renderer = URL(fileURLWithPath: CommandLine.arguments[1]).absoluteURL
        let root = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true).resolvingSymlinksInPath()
        let app = ReaderApp(renderer: renderer)
        let before = try FileManager.default.subpathsOfDirectory(atPath: root.path).sorted()
        let primary = root.appendingPathComponent("Primer.md")
        let plain = root.appendingPathComponent("Plain.md")
        app.application(NSApp, open: [plain, primary, primary, root.appendingPathComponent("Plain.txt")])
        try check(app.readers.count == 2, "Expected one window per Markdown file")
        let reader = app.readers[primary]!
        let view = reader.webView
        func loaded() -> Bool { !app.readers.values.contains { $0.webView.isLoading } }
        func js(_ script: String) async throws -> Bool {
            try await view.evaluateJavaScript(script) as? Bool == true
        }
        try await wait(for: "initial documents", until: loaded)
        try check(try await js("document.querySelector('article h1')?.textContent === 'Native reader' && !window.bad"),
                  "Expected rendered heading and inert raw HTML")
        try check(try await js("[...document.images].map(i => i.naturalWidth).join(',') === '360,0,0,0'"),
                  "Only the source-relative image should load")
        try await wait(for: "interactive reader", until: { !view.isLoading })
        let interactive = try await view.callAsyncJavaScript("""
          while (!document.querySelector('header .find')) {
            if (performance.now() > 5000) return false;
            await new Promise(requestAnimationFrame);
          }
          document.querySelector('header .find').click();
          if (!document.querySelector('.finder').open) return false;
          document.querySelector('.finder button').click();
          document.querySelector('header .chapters').click();
          if (!document.querySelector('.sheets').open) return false;
          document.querySelector('.sheets button').click();
          return true;
          """, arguments: [:], in: nil, contentWorld: .page)
        try check(interactive as? Bool == true, "Search or Chapters unavailable")
        _ = try await js("document.querySelectorAll('article a')[1].click(); true")
        try await wait(for: "fragment link") { view.url?.fragment == "finishing" }
        _ = try await js("document.querySelector('article a').click(); true")
        try await wait(for: "linked document") { app.readers.count == 3 && loaded() }
        let other = app.readers[root.appendingPathComponent("Other File.markdown")]!.webView
        let title = try await other.evaluateJavaScript("document.querySelector('article h1')?.textContent")
        try check(other.url?.fragment == "details" && title as? String == "Companion", "Wrong link target")
        reader.load()
        reader.load()
        try await wait(for: "reload", until: loaded)
        try check(try await js("!!document.querySelector('article h1')"), "Reload lost the document")
        for name in ["Missing.md", "Malformed.md"] {
            let source = root.appendingPathComponent(name)
            app.application(NSApp, open: [source])
            let broken = app.readers[source]!.webView
            try await wait(for: name) { !broken.isLoading }
            let label = broken.subviews.compactMap { $0 as? NSTextField }.first { !$0.isHidden }
            try check(label?.stringValue.contains(name) == true, "Expected readable error for \(name)")
        }
        let after = try FileManager.default.subpathsOfDirectory(atPath: root.path).sorted()
        try check(after == before, "Reader left sidecar files")
    }
}
