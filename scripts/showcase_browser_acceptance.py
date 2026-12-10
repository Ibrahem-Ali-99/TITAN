"""Playwright acceptance for the static showcase export."""

from __future__ import annotations

import argparse
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import ConsoleMessage, Request, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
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


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:4173/TITAN")
    parser.add_argument("--serve", action="store_true", help="Start npx serve on port 4173")
    parser.add_argument("--no-screenshots", action="store_true", help="Skip PNG regeneration")
    args = parser.parse_args()
    if args.serve:
        if not OUT.exists():
            raise SystemExit(f"missing export directory {OUT}; run npm run build:showcase first")
        server = subprocess.Popen(
            f'npx --yes serve "{OUT}" -l 4173',
            cwd=ROOT / "apps" / "web",
            shell=True,
        )
        time.sleep(5)
    else:
        server = None
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page()
            console_errors: list[str] = []
            bad_requests: list[str] = []

            def on_console(msg: ConsoleMessage) -> None:
                if msg.type == "error":
                    console_errors.append(msg.text)

            base = urlparse(args.base_url.rstrip("/"))
            allowed_port = base.port or (443 if base.scheme == "https" else 80)

            def on_request(req: Request) -> None:
                parsed = urlparse(req.url)
                if parsed.hostname in ("localhost", "127.0.0.1") and parsed.port not in (
                    None,
                    allowed_port,
                ):
                    bad_requests.append(req.url)
                for infra in (":8000", ":8123", ":9090", ":5432"):
                    if infra in req.url:
                        bad_requests.append(req.url)

            page.on("console", on_console)
            page.on("request", on_request)
            shot_dir = ROOT / "docs" / "assets" / "showcase-public"
            shot_dir.mkdir(parents=True, exist_ok=True)
            for route in ROUTES:
                url = f"{args.base_url.rstrip('/')}{route}"
                page.set_viewport_size({"width": 1280, "height": 900})
                response = page.goto(url, wait_until="domcontentloaded", timeout=60_000)
                page.wait_for_timeout(1500)
                assert response and response.ok, f"{url} failed"
                assert not page.locator("text=showcase fixture missing").count()
                assert page.get_by_role("navigation", name="Platform").count() >= 1
                assert page.get_by_role("heading", level=1).count() >= 1
                assert page.locator("text=Demo workspace").count() >= 1
                if not args.no_screenshots:
                    slug = route.strip("/").replace("/", "-") or "overview"
                    page.screenshot(path=str(shot_dir / f"{slug}-desktop.png"), full_page=True)
                    page.set_viewport_size({"width": 390, "height": 844})
                    page.screenshot(path=str(shot_dir / f"{slug}-mobile.png"), full_page=True)
            page.goto(f"{args.base_url.rstrip('/')}/evidence/", wait_until="domcontentloaded")
            page.wait_for_timeout(1500)
            page.reload(wait_until="domcontentloaded")
            page.wait_for_timeout(1500)
            assert page.locator("text=Engineering evidence").count() >= 1
            page.goto(f"{args.base_url.rstrip('/')}/streaming/", wait_until="domcontentloaded")
            page.wait_for_timeout(1000)
            page.get_by_role("button", name="Play").click()
            page.wait_for_timeout(800)
            page.goto(f"{args.base_url.rstrip('/')}/data-sources/", wait_until="domcontentloaded")
            page.wait_for_timeout(1000)
            simulate = page.get_by_role("button", name="Validate sample CSV")
            if simulate.count():
                simulate.first.click()
                page.wait_for_timeout(300)
            browser.close()
            assert not console_errors, f"console errors: {console_errors[:5]}"
            assert not bad_requests, f"unexpected requests: {bad_requests[:5]}"
        print("showcase browser acceptance passed", file=sys.stdout)
    finally:
        if server:
            server.terminate()


if __name__ == "__main__":
    main()
