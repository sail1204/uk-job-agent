// Print the text of a PDF, then the addresses behind its links, using macOS's own PDFKit.
import Foundation
import PDFKit

if let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) {
    print(document.string ?? "")
    for index in 0..<document.pageCount {
        for note in document.page(at: index)?.annotations ?? [] {
            if let url = note.url ?? (note.action as? PDFActionURL)?.url { print(url.absoluteString) }
        }
    }
}
