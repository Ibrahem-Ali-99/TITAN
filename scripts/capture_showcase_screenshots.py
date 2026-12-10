"""Capture showcase routes at multiple viewports for visual regression."""

from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ROUTES = [
    "/",
    "/streaming/",
    "/data-sources/",
    "/pipelines/",
    "/warehouse/",
    "/data-quality/",
    "/ml/",
    "/monitoring/",
    "/evidence/",
]
VIEWPORTS = [
    ("1920x1080", 1920, 1080),
    ("1440x900", 1440, 900),
    ("1280x800", 1280, 800),
    ("768x1024", 768, 1024),
    ("390x844", 390, 844),
]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:4173/TITAN")
    parser.add_argument("--out", default="docs/assets/showcase-redesign")
    parser.add_argument("--label", default="after", choices=("before", "after"))
    parser.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    out = ROOT / args.out / args.label
    out.mkdir(parents=True, exist_ok=True)
    gh_pages = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
    server = None
    if args.serve:
        if not gh_pages.exists():
            raise SystemExit("run npm run build:showcase first")
        import socket

        probe = socket.socket()
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
        probe.close()
        server = subprocess.Popen(
            f'npx --yes serve "{gh_pages}" -l {port}',
            cwd=ROOT / "apps" / "web",
            shell=True,
        )
        time.sleep(4)
        base_url = f"http://127.0.0.1:{port}/TITAN"
    else:
        base_url = args.base_url.rstrip("/")

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for vp_name, w, h in VIEWPORTS:
            page = browser.new_page(viewport={"width": w, "height": h})
            for route in ROUTES:
                url = f"{base_url}{route}"
                page.goto(url, wait_until="domcontentloaded", timeout=90_000)
                page.wait_for_timeout(1200)
                slug = route.strip("/").replace("/", "-") or "overview"
                page.screenshot(path=str(out / f"{slug}-{vp_name}.png"), full_page=True)
            page.close()
        browser.close()
    if server:
        server.terminate()
    print(f"captured {len(ROUTES) * len(VIEWPORTS)} shots -> {out}", file=sys.stdout)


if __name__ == "__main__":
    main()
