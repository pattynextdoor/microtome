import AppKit

@main
enum Microtome {
    @MainActor static func main() {
        let app = NSApplication.shared
        let delegate = ReaderApp(renderer: Bundle.main.url(forAuxiliaryExecutable: "tome")!)
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}
