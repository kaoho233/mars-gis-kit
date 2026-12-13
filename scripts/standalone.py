"""Build a self-contained Jezero lab. No network or third-party packages required."""
import base64
from pathlib import Path
import re
import sys

DOCS = Path(__file__).resolve().parents[1] / "docs"


def build(destination):
    def read(name):
        return (DOCS / name).read_text(encoding="utf-8")

    html = read("index.html").replace(
        '<link rel="stylesheet" href="atlas/style.css">',
        "<style>" + read("atlas/style.css") + "</style>",
    )
    image = base64.b64encode((DOCS / "atlas/jezero.jpg").read_bytes()).decode("ascii")

    def inline(match):
        code = read(match[1])
        code = code.replace('new URL("atlas/jezero.jpg",location.href).href', "photo.src")
        code = code.replace('"atlas/jezero.jpg"', '"data:image/jpeg;base64,' + image + '"')
        if "</script" in code.lower():
            raise ValueError("Unsafe inline script in " + match[1])
        return "<script>" + code + "</script>"

    html = re.sub(r'<script src="(atlas/\w+\.js)"></script>', inline, html)
    if 'src="atlas/' in html or 'href="atlas/' in html or image not in html:
        raise ValueError("Unresolved dependency")
    destination.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build(Path(sys.argv[1] if len(sys.argv) > 1 else "Chiji.html"))
