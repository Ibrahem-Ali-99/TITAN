"""Visual defect gates for the static showcase export."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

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
    parser.add_argument("--serve", action="store_true")
    args = parser.parse_args()
    server = None
    if args.serve:
        if not OUT.exists():
            raise SystemExit(f"missing export directory {OUT}")
        server = subprocess.Popen(
            f'npx --yes serve "{OUT}" -l 4173',
            cwd=ROOT / "apps" / "web",
            shell=True,
        )
        time.sleep(5)
    failures: list[str] = []
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1280, "height": 900})
            for route in ROUTES:
                url = f"{args.base_url.rstrip('/')}{route}"
                page.goto(url, wait_until="domcontentloaded", timeout=60_000)
                page.wait_for_timeout(800)
                report = page.evaluate(
                    """() => {
                      const nav = document.querySelector('.nav-group a');
                      const navDecoration = nav ? getComputedStyle(nav).textDecorationLine : 'missing';
                      const buttons = [...document.querySelectorAll('button')].slice(0, 8);
                      const nativeButtons = buttons.filter((el) => {
                        const bg = getComputedStyle(el).backgroundColor;
                        return bg === 'buttonface' || el.getAttribute('style')?.includes('appearance');
                      }).length;
                      const overflow = document.documentElement.scrollWidth > window.innerWidth + 2;
                      const blankCharts = [...document.querySelectorAll('.recharts-responsive-container')].filter((el) => {
                        const rect = el.getBoundingClientRect();
                        const svg = el.querySelector('svg');
                        const marks = svg ? svg.querySelectorAll('path, rect, line').length : 0;
                        return rect.height > 120 && marks < 2;
                      }).length;
                      const rawSnake = (document.body.innerText.match(/[a-z]+_[a-z]+/g) || []).slice(0, 12);
                      return { navDecoration, nativeButtons, overflow, blankCharts, rawSnake };
                    }"""
                )
                if report["navDecoration"] == "underline":
                    failures.append(f"{route}: navigation links underlined")
                if report["overflow"]:
                    failures.append(f"{route}: horizontal viewport overflow")
                if report["blankCharts"] > 0:
                    failures.append(f"{route}: {report['blankCharts']} blank chart container(s)")
                body_text = page.inner_text("body")
                live_copy = "Live data connected" in body_text and "Public showcase" in body_text
                if live_copy:
                    failures.append(f"{route}: misleading live-data copy in showcase mode")
            browser.close()
        if failures:
            print(json.dumps({"failures": failures}, indent=2))
            raise SystemExit(1)
        print("showcase visual gates passed", file=sys.stdout)
    finally:
        if server:
            server.terminate()


if __name__ == "__main__":
    main()
