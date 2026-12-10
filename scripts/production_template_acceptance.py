"""Production acceptance against the deployed GitHub Pages showcase."""

from __future__ import annotations

import json
import re
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import ConsoleMessage, Request, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "assets" / "template-frontend-migration" / "production"
AXE_URL = "https://cdn.jsdelivr.net/npm/axe-core@4.10.3/axe.min.js"
BASE = "https://ibrahem-ali-99.github.io/TITAN"
ROUTES = [
    ("/", "overview"),
    ("/streaming/", "streaming"),
    ("/data-sources/", "data-sources"),
    ("/pipelines/", "pipelines"),
    ("/warehouse/", "warehouse"),
    ("/data-quality/", "data-quality"),
    ("/monitoring/", "monitoring"),
    ("/ml/", "ml"),
    ("/evidence/", "evidence"),
]
INFRA_MARKERS = (":8000", ":8123", ":9090", ":5432", ":9092", ":9000", "localhost:8000")


def wait_settled(page: Any, timeout_ms: int = 2200) -> None:
    page.wait_for_timeout(timeout_ms)
    page.evaluate(
        """async () => {
          if (document.fonts?.ready) await document.fonts.ready;
        }"""
    )


def run_axe(page: Any, axe_src: str) -> list[Any]:
    page.evaluate(axe_src)
    result = page.evaluate(
        """async () => await axe.run(document, { resultTypes: ['violations'] })"""
    )
    return list(result.get("violations", []))


def set_theme(page: Any, theme: str) -> None:
    if theme == "dark":
        page.evaluate(
            """() => {
              document.documentElement.classList.add('dark');
              document.documentElement.style.colorScheme = 'dark';
            }"""
        )
    else:
        page.evaluate(
            """() => {
              document.documentElement.classList.remove('dark');
              document.documentElement.style.colorScheme = 'light';
            }"""
        )


def shot(page: Any, name: str, full_page: bool = False) -> str:
    path = OUT / name
    page.screenshot(path=path, full_page=full_page)
    return str(path.relative_to(ROOT)).replace("\\", "/")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    axe_src = urllib.request.urlopen(AXE_URL, timeout=30).read().decode("utf-8")
    report: dict[str, Any] = {
        "generated_at": datetime.now(UTC).isoformat(),
        "base_url": BASE,
        "routes": {},
        "refreshes": {},
        "interactive": {},
        "console_errors": [],
        "bad_requests": [],
        "screenshots": [],
    }
    console_errors: list[str] = []
    bad_requests: list[str] = []

    def on_console(msg: ConsoleMessage) -> None:
        if msg.type == "error":
            console_errors.append(msg.text)

    def on_request(req: Request) -> None:
        parsed = urlparse(req.url)
        host = parsed.hostname or ""
        if host in {"localhost", "127.0.0.1"}:
            bad_requests.append(req.url)
        if any(marker in req.url for marker in INFRA_MARKERS):
            bad_requests.append(req.url)
        if host and host not in {
            "ibrahem-ali-99.github.io",
            "fonts.googleapis.com",
            "fonts.gstatic.com",
            "cdn.jsdelivr.net",
        }:
            # Allow only pages + google fonts + axe CDN used by this script
            if host.endswith("github.io") or host.endswith("jsdelivr.net"):
                return
            if "googleapis" in host or "gstatic" in host:
                return
            bad_requests.append(req.url)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("console", on_console)
        page.on("request", on_request)

        for theme in ("light", "dark"):
            for path, slug in ROUTES:
                url = f"{BASE}{path}"
                response = page.goto(url, wait_until="domcontentloaded", timeout=120_000)
                assert response and response.ok, f"{url} failed: {response}"
                page.locator("h1").first.wait_for(timeout=60_000)
                set_theme(page, theme)
                wait_settled(page, 2500)
                assert page.locator("text=showcase fixture missing").count() == 0
                assert page.get_by_role("navigation", name="Platform").count() >= 1
                violations = run_axe(page, axe_src)
                key = f"{slug}:{theme}"
                report["routes"][key] = {
                    "status": response.status,
                    "h1": page.locator("h1").first.inner_text(),
                    "axe_violations": [v["id"] for v in violations],
                }
                rel = shot(page, f"{slug}-{theme}-1440x900.png")
                report["screenshots"].append(rel)

        # Direct refresh of each route
        for path, slug in ROUTES:
            url = f"{BASE}{path}"
            response = page.goto(url, wait_until="domcontentloaded", timeout=120_000)
            wait_settled(page, 1200)
            page.reload(wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            wait_settled(page, 1200)
            report["refreshes"][slug] = {
                "ok": bool(response and response.ok),
                "h1": page.locator("h1").first.inner_text(),
            }

        # Mobile captures
        page.set_viewport_size({"width": 390, "height": 844})
        for path, slug in ROUTES:
            page.goto(f"{BASE}{path}", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            wait_settled(page, 1800)
            rel = shot(page, f"{slug}-light-390x844.png")
            report["screenshots"].append(rel)

        # Interactive desktop checks
        page.set_viewport_size({"width": 1440, "height": 900})
        page.goto(f"{BASE}/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page)
        sort = page.get_by_label("Sort recent events")
        if sort.count():
            sort.click()
            wait_settled(page, 500)
            report["interactive"]["overview_dropdown"] = shot(
                page, "overview-dropdown-open-1440x900.png"
            )
            page.keyboard.press("Escape")
        theme_btn = page.get_by_role("button", name=re.compile("Switch to dark theme", re.I))
        if theme_btn.count():
            theme_btn.click()
            wait_settled(page, 700)
            report["interactive"]["theme_dark"] = shot(page, "overview-theme-dark-1440x900.png")
            page.get_by_role("button", name=re.compile("Switch to light theme", re.I)).click()
            wait_settled(page, 500)

        page.goto(f"{BASE}/streaming/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page)
        play = page.get_by_role("button", name=re.compile("play", re.I))
        if play.count():
            play.first.click()
            wait_settled(page, 1400)
            report["interactive"]["streaming_playback"] = shot(
                page, "streaming-playback-running-1440x900.png"
            )
        row = page.locator("table tbody tr").first
        if row.count():
            row.click()
            wait_settled(page, 800)
            report["interactive"]["streaming_inspector"] = shot(
                page, "streaming-inspector-open-1440x900.png"
            )
            page.keyboard.press("Escape")

        page.goto(f"{BASE}/data-sources/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page)
        report["interactive"]["data_sources"] = shot(page, "data-sources-upload-state-1440x900.png")

        page.goto(f"{BASE}/ml/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page, 2800)
        product = page.get_by_label("Evaluation product")
        if product.count():
            product.click()
            wait_settled(page, 500)
            report["interactive"]["ml_product_select"] = shot(
                page, "ml-product-select-open-1440x900.png"
            )
            page.keyboard.press("Escape")
        report["interactive"]["ml_charts"] = shot(page, "ml-charts-settled-1440x900.png")

        page.goto(f"{BASE}/warehouse/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page, 2800)
        report["interactive"]["warehouse_charts"] = shot(
            page, "warehouse-charts-settled-1440x900.png"
        )

        page.goto(f"{BASE}/evidence/", wait_until="domcontentloaded", timeout=120_000)
        page.locator("h1").first.wait_for(timeout=60_000)
        wait_settled(page)
        trigger = page.locator('[data-slot="accordion-trigger"]').first
        if trigger.count() and trigger.get_attribute("data-state") != "open":
            trigger.click()
            wait_settled(page, 500)
        report["interactive"]["evidence_expanded"] = shot(
            page, "evidence-expanded-detail-1440x900.png"
        )

        page.close()
        browser.close()

    report["console_errors"] = sorted(set(console_errors))
    report["bad_requests"] = sorted(set(bad_requests))
    unresolved = {
        key: value["axe_violations"]
        for key, value in report["routes"].items()
        if value["axe_violations"]
    }
    report["unresolved_axe"] = unresolved
    (OUT / "production-acceptance-report.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    summary = {
        "report": str(OUT / "production-acceptance-report.json"),
        "routes_checked": len(report["routes"]),
        "refreshes": len(report["refreshes"]),
        "screenshots": len(report["screenshots"]) + len(report["interactive"]),
        "unresolved_axe": unresolved,
        "console_errors": report["console_errors"],
        "bad_requests": report["bad_requests"],
    }
    print(json.dumps(summary, indent=2))
    if unresolved or report["console_errors"] or report["bad_requests"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
