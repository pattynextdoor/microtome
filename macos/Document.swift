import CryptoKit
import UniformTypeIdentifiers
import WebKit

struct Document {
    static let scheme = "microtome"
    static let extensions = ["md", "markdown"]
    let source: URL
    let page: URL
    let renderer: URL
    private let directory: URL
    private let prefix: String

    init(source: URL, renderer: URL) {
        self.source = source
        self.renderer = renderer
        directory = source.deletingLastPathComponent().resolvingSymlinksInPath()
        // The reader keys saved positions by pathname. Never expose the real path to the page.
        let key = SHA256.hash(data: Data(source.path.utf8)).map { String(format: "%02x", $0) }.joined()
        prefix = "/\(key)/"
        page = URL(string: "\(Self.scheme)://reader\(prefix)")!.appendingPathComponent(source.lastPathComponent)
    }

    func localFile(_ url: URL) -> URL? {
        guard url.scheme == Self.scheme, url.host == page.host, url.port == nil,
              url.user == nil, url.password == nil else { return nil }
        let path = url.path(percentEncoded: false)
        guard path.hasPrefix(prefix), !path.contains("\0") else { return nil }
        let relative = String(path.dropFirst(prefix.count))
        guard !relative.split(separator: "/", omittingEmptySubsequences: false).contains(where: {
            $0.isEmpty || $0 == "." || $0 == ".."
        }) else { return nil }
        return directory.appendingPathComponent(relative, isDirectory: false)
    }

    // Refuse symlinks in any component and inspect the same descriptor we consume.
    private func openFile(_ file: URL) throws -> FileHandle {
        let fd = open(file.path, O_RDONLY | O_NOFOLLOW_ANY | O_NONBLOCK | O_CLOEXEC)
        guard fd >= 0 else { throw POSIXError(POSIXErrorCode(rawValue: errno) ?? .EIO) }
        let handle = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        var info = stat()
        guard fstat(fd, &info) == 0, info.st_mode & S_IFMT == S_IFREG else {
            try handle.close()
            throw CocoaError(.fileReadUnsupportedScheme)
        }
        return handle
    }

    func response(for url: URL) throws -> (Data, String) {
        guard let file = localFile(url) else { throw URLError(.noPermissionsToReadFile) }
        if file == source {
            let input = try openFile(source)
            defer { try? input.close() }
            let process = Process()
            process.executableURL = renderer
            process.arguments = ["--interactive"]
            process.standardInput = input
            let output = Pipe()
            process.standardOutput = output
            process.standardError = output
            try process.run()
            let data = try output.fileHandleForReading.readToEnd() ?? Data()
            process.waitUntilExit()
            guard process.terminationStatus == 0 else {
                let message = String(decoding: data.prefix(1024), as: UTF8.self)
                throw NSError(domain: "Microtome", code: Int(process.terminationStatus), userInfo: [
                    NSLocalizedDescriptionKey: message.isEmpty ? "Could not render this document." : message
                ])
            }
            return (data, "text/html")
        }
        guard let type = UTType(filenameExtension: file.pathExtension), type.conforms(to: .image),
              let mime = type.preferredMIMEType else { throw URLError(.unsupportedURL) }
        let input = try openFile(file)
        defer { try? input.close() }
        return (try input.readToEnd() ?? Data(), mime)
    }
}

@MainActor
final class DocumentLoader: NSObject, WKURLSchemeHandler {
    let document: Document
    private var pending = Set<ObjectIdentifier>()

    init(_ document: Document) { self.document = document }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { task.didFailWithError(URLError(.badURL)); return }
        let id = ObjectIdentifier(task)
        pending.insert(id)
        Task { [weak self, document] in
            let result = await Task.detached(priority: .userInitiated) {
                Result { try document.response(for: url) }
            }.value
            // WebKit rejects callbacks after cancellation, including during a reload.
            guard self?.pending.remove(id) != nil else { return }
            switch result {
            case let .success((data, mime)):
                task.didReceive(URLResponse(url: url, mimeType: mime, expectedContentLength: data.count,
                                            textEncodingName: mime == "text/html" ? "utf-8" : nil))
                task.didReceive(data)
                task.didFinish()
            case let .failure(error): task.didFailWithError(error)
            }
        }
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {
        pending.remove(ObjectIdentifier(task))
    }
}
