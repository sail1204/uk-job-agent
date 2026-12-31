"""Turn the HTML in job feeds into plain text."""
import html
import re
from html.parser import HTMLParser

BLOCKS = {"p", "div", "br", "li", "ul", "ol", "h1", "h2", "h3", "h4", "h5", "h6", "tr"}
SKIP = {"script", "style"}


class _Text(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts, self.skipping = [], 0

    def handle_starttag(self, tag, attrs):
        if tag in SKIP:
            self.skipping += 1
        elif tag in BLOCKS:
            self.parts.append("\n• " if tag == "li" else "\n")

    def handle_endtag(self, tag):
        if tag in SKIP:
            self.skipping -= 1
        elif tag in BLOCKS:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skipping:
            self.parts.append(data)


def to_text(markup: str) -> str:
    parser = _Text()
    parser.feed(markup or "")
    parser.close()
    return tidy("".join(parser.parts))


def tidy(text: str) -> str:
    text = re.sub(r"[^\S\n]+", " ", (text or "").replace("\r", ""))
    text = re.sub(r"•\s*\n\s*", "• ", text)
    return re.sub(r"\n\s*\n+", "\n\n", text).strip()


def unescape_to_text(markup: str) -> str:
    """Greenhouse sends HTML that has itself been escaped."""
    return to_text(html.unescape(markup or ""))
