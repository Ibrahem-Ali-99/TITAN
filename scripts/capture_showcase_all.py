"""Capture all showcase routes — desktop viewport/full and mobile viewport at 1440×900 and 390×844."""

from __future__ import annotations

import argparse
import subprocess
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "assets" / "showcase-redesign" / "after"
GH_PAGES = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
ROUTES = [
    ("/", "overview"),
    ("/streaming/", "streaming"),
    ("/data-sources/", "data-sources"),
    ("/pipelines/", "pipelines"),
    ("/warehouse/", "warehouse"),
    ("/data-quality/", "data-quality"),
    ("/ml/", "ml"),
    ("/monitoring/", "monitoring"),
    ("/evidence/", "evidence"),
]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    server = None
    if args.serve:
        if not GH_PAGES.exists():
            raise SystemExit(f"missing export directory {GH_PAGES}")
        import socket

        probe = socket.socket()
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
        probe.close()
        server = subprocess.Popen(
            f'npx --yes serve "{GH_PAGES}" -l {port}',
            cwd=ROOT / "apps" / "web",
            shell=True,
        )
        time.sleep(4)
        base_url = f"http://127.0.0.1:{port}/TITAN"
    else:
        base_url = "http://localhost:4173/TITAN"

    OUT.mkdir(parents=True, exist_ok=True)
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            desktop = browser.new_page(viewport={"width": 1440, "height": 900})
            mobile = browser.new_page(viewport={"width": 390, "height": 844})
            for route, slug in ROUTES:
                url = f"{base_url.rstrip('/')}{route}"
                desktop.goto(url, wait_until="domcontentloaded", timeout=60_000)
                if slug in {"overview", "warehouse", "monitoring", "ml"}:
                    try:
                        desktop.wait_for_selector(
                            ".recharts-responsive-container svg path", timeout=8_000
                        )
                    except Exception:
                        desktop.wait_for_timeout(1200)
                else:
                    desktop.wait_for_timeout(1200)
                if slug == "streaming":
                    play = desktop.get_by_role("button", name="Play")
                    if play.count():
                        play.click()
                        desktop.wait_for_timeout(600)
                mobile.goto(url, wait_until="domcontentloaded", timeout=60_000)
                mobile.wait_for_timeout(1000)
                desktop.screenshot(path=str(OUT / f"{slug}-1440x900-viewport.png"), full_page=False)
                desktop.screenshot(path=str(OUT / f"{slug}-1440x900-full.png"), full_page=True)
                mobile.screenshot(path=str(OUT / f"{slug}-390x844-viewport.png"), full_page=False)
                print(f"captured {slug}")
            browser.close()
    finally:
        if server:
            server.terminate()


if __name__ == "__main__":
    main()
