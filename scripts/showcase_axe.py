"""Run axe-core accessibility checks against the static showcase export."""

from __future__ import annotations

import argparse
from typing import Any
import json
import subprocess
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


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://localhost:4173/TITAN")
    parser.add_argument("--serve", action="store_true")
    parser.add_argument("--out", default="docs/assets/showcase-redesign/axe-report.json")
    parser.add_argument(
        "--routes",
        nargs="*",
        default=None,
        help="optional route list (e.g. / /streaming/ /evidence/)",
    )
    args = parser.parse_args()
    routes = args.routes if args.routes else ROUTES

    server = None
    if args.serve:
        gh_pages = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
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
        args.base_url = f"http://127.0.0.1:{port}/TITAN"

    findings: list[dict[str, Any]] = []
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            page = browser.new_page(viewport={"width": 1440, "height": 900})
            for theme in ("dark", "light"):
                for route in routes:
                    url = f"{args.base_url.rstrip('/')}{route}"
                    page.goto(url, wait_until="domcontentloaded", timeout=60_000)
                    page.evaluate(
                        """(theme) => {
                          document.documentElement.dataset.theme = theme;
                          try { localStorage.setItem('titan-theme', theme); } catch (_) {}
                          const app = document.querySelector('.app');
                          if (!app) return;
                          if (theme === 'light') app.classList.add('light');
                          else app.classList.remove('light');
                        }""",
                        theme,
                    )
                    page.wait_for_timeout(1200)
                    results = page.evaluate(
                        """async () => {
                          const script = document.createElement('script');
                          script.src = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.3/axe.min.js';
                          document.head.appendChild(script);
                          await new Promise((resolve, reject) => {
                            script.onload = resolve;
                            script.onerror = reject;
                          });
                          // @ts-ignore
                          return await window.axe.run(document, { resultTypes: ['violations'] });
                        }"""
                    )
                    violations = results.get("violations", [])
                    findings.append({"theme": theme, "route": route, "violations": violations})
            browser.close()
    finally:
        if server:
            server.terminate()

    out_path = ROOT / args.out
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(findings, indent=2), encoding="utf-8")

    total = sum(len(item["violations"]) for item in findings)
    print(f"Wrote {out_path} · {total} violation groups across {len(routes)} routes")
    for item in findings:
        for violation in item["violations"]:
            impact = violation.get("impact")
            violation_id = violation.get("id")
            help_text = violation.get("help")
            print(f"- {item['route']} [{impact}] {violation_id}: {help_text}")
    return 1 if total else 0


if __name__ == "__main__":
    raise SystemExit(main())
