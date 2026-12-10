import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "apps" / "web" / "showcase" / "api-manifest.json"


def test_api_manifest_lists_console_endpoints() -> None:
    spec = json.loads(MANIFEST.read_text(encoding="utf-8"))
    paths = {item["path"] for item in spec["endpoints"]}
    assert "/api/v1/warehouse/status" in paths
    assert "/api/v1/monitoring/overview" in paths
    assert "/health/ready" in paths


def test_snapshot_contract_when_present() -> None:
    snapshot_path = ROOT / "apps" / "web" / "showcase" / "fixtures" / "snapshot.json"
    if not snapshot_path.exists():
        return
    snapshot = json.loads(snapshot_path.read_text(encoding="utf-8"))
    assert snapshot["manifest"]["dataset"]["seed"] == 61226
    assert snapshot["manifest"]["dataset"]["profile"] == "forecasting"
    assert snapshot["responses"]
