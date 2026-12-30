import AppKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class ReaderApp: NSObject, NSApplicationDelegate {
    private let renderer: URL
    private(set) var readers: [URL: Reader] = [:]
    private var cascade = NSPoint.zero
    private var current: Reader? { NSApp.keyWindow?.windowController as? Reader }

    init(renderer: URL) { self.renderer = renderer }

    func applicationWillFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let submenu = NSMenu(title: title)
            bar.addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = submenu
            return submenu
        }
        let app = menu("Microtome")
        app.addItem(withTitle: "About Microtome", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        app.addItem(.separator())
        app.addItem(withTitle: "Hide Microtome", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(withTitle: "Quit Microtome", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let file = menu("File")
        file.addItem(withTitle: "Open…", action: #selector(chooseFile), keyEquivalent: "o")
        file.addItem(withTitle: "Reload", action: #selector(reload), keyEquivalent: "r")
        file.addItem(withTitle: "Show in Finder", action: #selector(reveal), keyEquivalent: "")
        file.addItem(.separator())
        file.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        file.addItem(withTitle: "Print…", action: #selector(printDocument), keyEquivalent: "p")
        let edit = menu("Edit")
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        let windows = menu("Window")
        windows.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls where url.isFileURL && Document.extensions.contains(url.pathExtension.lowercased()) {
            let directory = url.deletingLastPathComponent().resolvingSymlinksInPath()
            open(directory.appendingPathComponent(url.lastPathComponent, isDirectory: false))
        }
    }

    func open(_ source: URL, fragment: String? = nil) {
        let reader: Reader
        if let existing = readers[source] {
            reader = existing
            if fragment != nil { reader.load(fragment: fragment) }
        } else {
            reader = Reader(document: Document(source: source, renderer: renderer), app: self)
            readers[source] = reader
            if let window = reader.window { cascade = window.cascadeTopLeft(from: cascade) }
            reader.load(fragment: fragment)
        }
        reader.showWindow(nil)
        reader.window?.makeFirstResponder(reader.webView)
    }

    func closed(_ source: URL) { readers[source] = nil }

    func applicationOpenUntitledFile(_ sender: NSApplication) -> Bool {
        chooseFile()
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    @objc private func chooseFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = Document.extensions.compactMap { UTType(filenameExtension: $0) }
        panel.allowsMultipleSelection = true
        if panel.runModal() == .OK { application(NSApp, open: panel.urls) }
        if readers.isEmpty { NSApp.terminate(nil) }
    }

    @objc private func reload() { current?.load() }
    @objc private func reveal() {
        if let source = current?.documentSource.source {
            NSWorkspace.shared.activateFileViewerSelecting([source])
        }
    }
    @objc private func printDocument() {
        guard let reader = current, let window = reader.window else { return }
        reader.webView.printOperation(with: .shared).runModal(for: window, delegate: nil,
                                                           didRun: nil, contextInfo: nil)
    }
}
