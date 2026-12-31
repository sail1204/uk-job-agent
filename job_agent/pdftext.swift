// Print the text of a PDF using macOS's own PDFKit.
import Foundation
import PDFKit

print(PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1]))?.string ?? "")
