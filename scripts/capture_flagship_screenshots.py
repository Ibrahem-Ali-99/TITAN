"""Capture flagship showcase routes at 1440x900 (viewport and full-page)."""

from __future__ import annotations

import argparse
import subprocess
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "assets" / "showcase-flagship"
GH_PAGES = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
ROUTES = [
    ("/", "overview"),
    ("/streaming/", "streaming"),
    ("/evidence/", "evidence"),
]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:4173/TITAN")
    parser.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    server = None
    if args.serve:
        if not GH_PAGES.exists():
            raise SystemExit(f"missing export directory {GH_PAGES}")
        server = subprocess.Popen(
            f'npx --yes serve "{GH_PAGES}" -l 4173',
            cwd=ROOT / "apps" / "web",
            shell=True,
        )
        time.sleep(5)
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            for route, slug in ROUTES:
                url = f"{args.base_url.rstrip('/')}{route}"
                page.goto(url, wait_until="domcontentloaded", timeout=60_000)
                page.wait_for_timeout(1200)
                if slug == "streaming":
                    play = page.get_by_role("button", name="Play")
                    if play.count():
                        play.click()
                        page.wait_for_timeout(600)
                viewport_path = OUT / f"{slug}-1440x900-viewport.png"
                full_path = OUT / f"{slug}-1440x900-full.png"
                page.screenshot(path=str(viewport_path), full_page=False)
                page.screenshot(path=str(full_path), full_page=True)
                print(f"captured {viewport_path}")
                print(f"captured {full_path}")
            browser.close()
    finally:
        if server:
            server.terminate()


if __name__ == "__main__":
    main()
