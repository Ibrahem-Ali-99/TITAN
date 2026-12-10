"""Acceptance for showcase final polish: dark default, DQ semantics, evidence visuals."""

from __future__ import annotations

import json
import subprocess
import time
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import ConsoleMessage, Request, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "assets" / "showcase-final-polish"
AXE_URL = "https://cdn.jsdelivr.net/npm/axe-core@4.10.3/axe.min.js"
GH_PAGES = ROOT / "apps" / "web" / ".showcase" / "gh-pages"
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
INFRA_MARKERS = (":8000", ":8123", ":9090", ":5432", ":9092", "localhost:8000")
OVERFLOW_JS = (
    "() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1"
)


def wait_settled(page: Any, timeout_ms: int = 2000) -> None:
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
    page.evaluate(
        """(theme) => {
          localStorage.setItem('theme', theme);
          const root = document.documentElement;
          if (theme === 'dark') {
            root.classList.add('dark');
            root.style.colorScheme = 'dark';
          } else {
            root.classList.remove('dark');
            root.style.colorScheme = 'light';
          }
        }""",
        theme,
    )


def shot(page: Any, name: str, full_page: bool = False) -> str:
    path = OUT / name
    page.screenshot(path=path, full_page=full_page)
    return str(path.relative_to(ROOT)).replace("\\", "/")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    if not GH_PAGES.exists():
        raise SystemExit("missing showcase export; run npm run build:showcase first")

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
    time.sleep(3)
    base = f"http://127.0.0.1:{port}/TITAN"
    axe_src = urllib.request.urlopen(AXE_URL, timeout=30).read().decode("utf-8")

    report: dict[str, Any] = {
        "generated_at": datetime.now(UTC).isoformat(),
        "base_url": base,
        "routes": {},
        "theme": {},
        "data_quality": {},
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
        if host in {"localhost", "127.0.0.1"} and parsed.port not in {None, port}:
            bad_requests.append(req.url)
        if any(marker in req.url for marker in INFRA_MARKERS):
            bad_requests.append(req.url)

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch()
            context = browser.new_context(viewport={"width": 1440, "height": 900})
            # First-time visitor: no theme key in storage
            page = context.new_page()
            page.on("console", on_console)
            page.on("request", on_request)
            page.goto(f"{base}/", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            wait_settled(page, 1500)
            first_theme = page.evaluate(
                """() => ({
                  hasDarkClass: document.documentElement.classList.contains('dark'),
                  stored: localStorage.getItem('theme'),
                  colorScheme: document.documentElement.style.colorScheme || null,
                })"""
            )
            report["theme"]["first_visit"] = first_theme
            assert first_theme["hasDarkClass"], "first visit must open in dark mode"

            # Persist preference across navigation + refresh
            set_theme(page, "light")
            wait_settled(page, 400)
            page.get_by_role("navigation", name="Platform").get_by_role(
                "link", name="Evidence"
            ).click()
            page.locator("h1").first.wait_for(timeout=60_000)
            wait_settled(page, 800)
            after_nav = page.evaluate("() => document.documentElement.classList.contains('dark')")
            page.reload(wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            wait_settled(page, 800)
            after_reload = page.evaluate(
                """() => ({
                  hasDarkClass: document.documentElement.classList.contains('dark'),
                  stored: localStorage.getItem('theme'),
                })"""
            )
            report["theme"]["persist_light"] = {
                "after_nav_is_dark": after_nav,
                "after_reload": after_reload,
            }
            assert after_nav is False
            assert after_reload["stored"] == "light"
            assert after_reload["hasDarkClass"] is False

            set_theme(page, "dark")
            wait_settled(page, 400)

            for theme in ("dark", "light"):
                for path, slug in ROUTES:
                    page.goto(f"{base}{path}", wait_until="domcontentloaded", timeout=120_000)
                    page.locator("h1").first.wait_for(timeout=60_000)
                    set_theme(page, theme)
                    wait_settled(page, 1800)
                    violations = run_axe(page, axe_src)
                    overflow = page.evaluate(OVERFLOW_JS)
                    key = f"{slug}:{theme}"
                    report["routes"][key] = {
                        "h1": page.locator("h1").first.inner_text(),
                        "axe_violations": [v["id"] for v in violations],
                        "overflow": overflow,
                    }

            # Data quality + evidence screenshots both themes
            for theme in ("dark", "light"):
                for path, slug in (("/data-quality/", "data-quality"), ("/evidence/", "evidence")):
                    page.goto(f"{base}{path}", wait_until="domcontentloaded", timeout=120_000)
                    page.locator("h1").first.wait_for(timeout=60_000)
                    set_theme(page, theme)
                    wait_settled(page, 2200)
                    report["screenshots"].append(
                        shot(page, f"{slug}-{theme}-1440x900.png", full_page=False)
                    )
                    report["screenshots"].append(
                        shot(page, f"{slug}-{theme}-1440x900-full.png", full_page=True)
                    )

            # DQ semantics checks
            page.goto(f"{base}/data-quality/", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            set_theme(page, "dark")
            wait_settled(page, 2200)
            dq = page.evaluate(
                """() => {
                  const text = document.body.innerText;
                  return {
                    hasValidationChecks: text.includes('Validation checks'),
                    hasValidationFindings: text.includes('Validation findings'),
                    hasWarehouseOrderItems: text.includes('Warehouse order items'),
                    hasWhOrderItems: /\\bWh Order Items\\b/.test(text),
                    hasBlockingIfFailed: text.includes('Blocking if failed'),
                    hasPassed: text.includes('Passed'),
                    hasBlocksPublicationOnPassed: false,
                  };
                }"""
            )
            # Ensure Passed rows never show an active "Blocks publication" badge.
            dq["passed_rows_blocking_label"] = page.evaluate(
                """() => {
                  const rows = [...document.querySelectorAll('table tbody tr')];
                  return rows.map((row) => {
                    const badges = [...row.querySelectorAll('[data-slot=badge], .border')]
                      .map((el) => el.textContent?.trim() || '')
                      .filter(Boolean);
                    return badges;
                  }).filter((badges) => badges.includes('Passed'));
                }"""
            )
            report["data_quality"] = dq
            assert dq["hasValidationChecks"], "expected Validation checks heading"
            assert not dq["hasValidationFindings"], "legacy Validation findings heading present"
            assert dq["hasWarehouseOrderItems"], "expected human-readable warehouse order items"
            assert not dq["hasWhOrderItems"], "legacy Wh Order Items label still present"
            assert dq["hasBlockingIfFailed"], "successful blocking checks need Blocking if failed"
            for badges in dq["passed_rows_blocking_label"]:
                assert "Blocks publication" not in badges, badges

            # Mobile overflow for DQ + Evidence
            page.set_viewport_size({"width": 390, "height": 844})
            for path, slug in (("/data-quality/", "data-quality"), ("/evidence/", "evidence")):
                page.goto(f"{base}{path}", wait_until="domcontentloaded", timeout=120_000)
                page.locator("h1").first.wait_for(timeout=60_000)
                set_theme(page, "dark")
                wait_settled(page, 1600)
                report["screenshots"].append(shot(page, f"{slug}-dark-390x844.png"))
                overflow = page.evaluate(OVERFLOW_JS)
                report["routes"][f"{slug}:mobile"] = {"overflow": overflow}
                assert not overflow, f"mobile overflow on {slug}"

            # Dark interactive states
            page.set_viewport_size({"width": 1440, "height": 900})
            page.goto(f"{base}/data-quality/", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            set_theme(page, "dark")
            wait_settled(page, 1500)
            evidence_btn = page.get_by_role("button", name="Evidence").first
            if evidence_btn.count():
                evidence_btn.click()
                wait_settled(page, 700)
                expanded = page.locator("[id^=quality-evidence-]").first
                assert expanded.count(), "expanded evidence row missing"
                box = expanded.bounding_box()
                assert box and box["width"] > 700, "expanded evidence should span the table width"
                report["interactive"]["dq_evidence_expanded"] = shot(
                    page, "data-quality-evidence-expanded-dark-1440x900.png"
                )
                report["interactive"]["dq_evidence_expanded_light"] = None
                set_theme(page, "light")
                wait_settled(page, 500)
                report["interactive"]["dq_evidence_expanded_light"] = shot(
                    page, "data-quality-evidence-expanded-light-1440x900.png"
                )
                set_theme(page, "dark")

            page.goto(f"{base}/evidence/", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            set_theme(page, "dark")
            wait_settled(page, 1500)
            evidence_trigger = page.locator('[data-slot="accordion-trigger"]').first
            if evidence_trigger.count() and evidence_trigger.get_attribute("data-state") != "open":
                evidence_trigger.click()
                wait_settled(page, 500)
            report["interactive"]["evidence_expanded"] = shot(
                page, "evidence-expanded-dark-1440x900.png"
            )

            page.goto(f"{base}/", wait_until="domcontentloaded", timeout=120_000)
            page.locator("h1").first.wait_for(timeout=60_000)
            set_theme(page, "dark")
            wait_settled(page, 1000)
            sort = page.get_by_label("Sort recent events")
            if sort.count():
                sort.click()
                wait_settled(page, 500)
                report["interactive"]["overview_dropdown_dark"] = shot(
                    page, "overview-dropdown-dark-1440x900.png"
                )
                page.keyboard.press("Escape")

            page.close()
            browser.close()
    finally:
        server.terminate()

    report["console_errors"] = sorted(set(console_errors))
    report["bad_requests"] = sorted(set(bad_requests))
    unresolved = {
        key: value["axe_violations"]
        for key, value in report["routes"].items()
        if value.get("axe_violations")
    }
    report["unresolved_axe"] = unresolved
    (OUT / "acceptance-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    summary = {
        "report": str(OUT / "acceptance-report.json"),
        "first_visit_dark": report["theme"]["first_visit"]["hasDarkClass"],
        "routes_checked": len(report["routes"]),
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
