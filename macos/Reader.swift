import AppKit
import WebKit

@MainActor
final class Reader: NSWindowController, NSWindowDelegate, WKNavigationDelegate {
    let documentSource: Document
    let webView: WKWebView
    private weak var app: ReaderApp?
    private let errorLabel = NSTextField(wrappingLabelWithString: "")

    init(document: Document, app: ReaderApp) {
        self.app = app
        documentSource = document
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(DocumentLoader(document), forURLScheme: Document.scheme)
        webView = WKWebView(frame: .zero, configuration: config)
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1024, height: 780),
                              styleMask: [.titled, .closable, .miniaturizable, .resizable],
                              backing: .buffered, defer: false)
        super.init(window: window)
        window.delegate = self
        window.isReleasedWhenClosed = false
        window.representedURL = document.source
        window.title = document.source.lastPathComponent
        window.minSize = NSSize(width: 360, height: 300)
        window.appearance = NSAppearance(named: .darkAqua)
        window.backgroundColor = NSColor(srgbRed: 16/255, green: 18/255, blue: 20/255, alpha: 1)
        window.contentView = webView
        window.center()
        webView.underPageBackgroundColor = window.backgroundColor
        webView.navigationDelegate = self
        webView.allowsMagnification = true
        webView.allowsBackForwardNavigationGestures = true
        errorLabel.isHidden = true
        errorLabel.alignment = .center
        errorLabel.isSelectable = true
        errorLabel.translatesAutoresizingMaskIntoConstraints = false
        webView.addSubview(errorLabel)
        NSLayoutConstraint.activate([
            errorLabel.centerXAnchor.constraint(equalTo: webView.centerXAnchor),
            errorLabel.centerYAnchor.constraint(equalTo: webView.centerYAnchor),
            errorLabel.widthAnchor.constraint(lessThanOrEqualTo: webView.widthAnchor, multiplier: 0.85)
        ])
    }

    required init?(coder: NSCoder) { nil }

    func load(fragment: String? = nil) {
        errorLabel.isHidden = true
        var parts = URLComponents(url: documentSource.page, resolvingAgainstBaseURL: false)!
        parts.fragment = fragment
        webView.load(URLRequest(url: parts.url!, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    func windowWillClose(_ notification: Notification) {
        webView.stopLoading()
        app?.closed(documentSource.source)
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        let local = documentSource.localFile(url)
        if local == documentSource.source && action.targetFrame?.isMainFrame == true {
            decisionHandler(.allow)
            return
        }
        decisionHandler(.cancel)
        guard action.navigationType == .linkActivated else { return }
        if let file = local, Document.extensions.contains(file.pathExtension.lowercased()) {
            app?.open(file, fragment: url.fragment(percentEncoded: false))
        } else if ["http", "https"].contains(url.scheme), url.host != nil {
            NSWorkspace.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) { show(error) }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!,
                 withError error: Error) { show(error) }

    private func show(_ error: Error) {
        if (error as? URLError)?.code == .cancelled { return }
        errorLabel.stringValue = "Could not open \(documentSource.source.lastPathComponent)\n\n\(error.localizedDescription)"
        errorLabel.isHidden = false
    }
}
