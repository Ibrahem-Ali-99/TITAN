"""Record API fixtures for the static GitHub Pages showcase.

Requires an isolated Compose stack (default: COMPOSE_PROJECT_NAME=titan-showcase).
Generates forecasting profile history (42 days, seed 61226), runs processing pipelines,
verifies warehouse readiness, then records API responses and an event replay bundle.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from scripts.envfile import load_env_file

ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "apps" / "web" / "showcase" / "fixtures"
MANIFEST_DOC = ROOT / "apps" / "web" / "showcase" / "api-manifest.json"
SHOWCASE_ENV_FILE = ROOT / ".env.showcase.example"
PROFILE = "forecasting"
HISTORY_DAYS = 42
SEED = 61226


def main() -> None:
    skip_stack = "--skip-stack" in sys.argv
    api_base = os.environ.get("API_BASE_URL", "http://127.0.0.1:28000").rstrip("/")
    if not skip_stack:
        _ensure_docker()
        _run_stack_pipeline(api_base)
    _verify_ready(api_base)
    manifest_spec = json.loads(MANIFEST_DOC.read_text(encoding="utf-8"))
    responses, import_ids = _record_responses(api_base, manifest_spec)
    for import_id in import_ids:
        key, entry = _fetch(api_base, "GET", f"/api/v1/ingestion/imports/{import_id}")
        responses[key] = entry
    replay_text = _export_replay_bundle()
    normalized_responses = {
        key: {"status": entry["status"], "body": _parse_body(entry["body"])}
        for key, entry in responses.items()
    }
    snapshot_doc: dict[str, Any] = {
        "manifest": {},
        "responses": dict(sorted(normalized_responses.items())),
    }
    FIXTURES.mkdir(parents=True, exist_ok=True)
    snapshot_path = FIXTURES / "snapshot.json"
    replay_path = FIXTURES / "event-replay.jsonl"
    manifest_path = FIXTURES / "manifest.json"
    replay_path.write_text(replay_text, encoding="utf-8")
    snapshot_sha = _sha256_bytes(json.dumps(snapshot_doc["responses"], sort_keys=True).encode())
    replay_sha = _sha256_bytes(replay_text.encode())
    warehouse = normalized_responses["GET /api/v1/warehouse/status"]["body"]
    manifest = {
        "source_commit": _git_commit(),
        "recorded_at": datetime.now(UTC).isoformat(),
        "dataset": {"profile": PROFILE, "history_days": HISTORY_DAYS, "seed": SEED},
        "publication": {
            "warehouse_publication_id": warehouse.get("warehouse_publication_id"),
            "silver_publication_id": warehouse.get("silver_publication_id"),
            "ready": bool(warehouse.get("ready")),
        },
        "methodology": (
            "Isolated Compose project with synthetic forecasting profile; "
            "Bronze/Silver Spark availableNow; titan_warehouse and titan_ml; "
            "GET responses captured from live API; "
            "event-replay.jsonl from PostgreSQL commerce_events."
        ),
        "fixture_hashes": {"snapshot_sha256": snapshot_sha, "replay_sha256": replay_sha},
    }
    snapshot_doc["manifest"] = manifest
    snapshot_path.write_text(json.dumps(snapshot_doc, indent=2) + "\n", encoding="utf-8")
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    (FIXTURES / "api-manifest.json").write_text(
        MANIFEST_DOC.read_text(encoding="utf-8"), encoding="utf-8"
    )
    print(
        json.dumps(
            {
                "recorded": len(responses),
                "replay_lines": replay_text.count(chr(10)),
                "manifest": manifest,
            },
            indent=2,
        )
    )


def _git_commit() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return "unknown"


def _sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _stable_query(query: dict[str, Any]) -> str:
    parts: list[str] = []
    for key in sorted(query):
        value = query[key]
        if isinstance(value, bool):
            value = str(value).lower()
        parts.append(f"{key}={value}")
    return "&".join(parts)


def _parse_body(body: str | dict[str, Any]) -> Any:
    if isinstance(body, dict):
        return body
    try:
        return json.loads(body)
    except json.JSONDecodeError:
        return body


def _ensure_docker() -> None:
    try:
        subprocess.run(["docker", "info"], check=True, capture_output=True)
    except (subprocess.CalledProcessError, FileNotFoundError) as exc:
        raise SystemExit(
            "Docker is unavailable. Start Docker Desktop, then re-run record_showcase_snapshot.py."
        ) from exc


def _compose_env() -> dict[str, str]:
    env = os.environ.copy()
    if SHOWCASE_ENV_FILE.exists():
        for line in SHOWCASE_ENV_FILE.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env.setdefault(key, value)
    env.setdefault("COMPOSE_PROJECT_NAME", "titan-showcase")
    env.setdefault(
        "COMPOSE_FILE",
        "docker-compose.yml;docker-compose.clone.yml;docker-compose.showcase.yml",
    )
    return env


def _run(cmd: list[str], *, env: dict[str, str] | None = None, check: bool = True) -> None:
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=ROOT, env=env or os.environ, check=check)


def _run_stack_pipeline(api_base: str) -> None:
    env = _compose_env()
    env_file = SHOWCASE_ENV_FILE
    compose = ["docker", "compose", "--env-file", str(env_file)]
    _run(
        compose
        + [
            "up",
            "--build",
            "-d",
            "--wait",
            "kafka",
            "postgres",
            "clickhouse",
            "minio",
            "migrate",
            "ingestion",
            "api",
        ],
        env=env,
    )
    _run(compose + ["--profile", "processing", "run", "--rm", "lake-init"], env=env)
    load_env_for_host(env)
    _run(
        [
            sys.executable,
            "-m",
            "event_generator",
            "--profile",
            PROFILE,
            "--history-days",
            str(HISTORY_DAYS),
            "--seed",
            str(SEED),
            "--rate",
            "0",
        ],
        env=env,
    )
    _run(compose + ["--profile", "processing", "run", "--rm", "spark-bronze"], env=env)
    _run(compose + ["--profile", "processing", "run", "--rm", "spark-silver"], env=env)
    os.environ["PYTHONPATH"] = env.get(
        "PYTHONPATH",
        "pipelines/warehouse/src;pipelines/quality/src;pipelines/ml/src;pipelines/dagster/src",
    )
    _run([sys.executable, "-m", "scripts.run_pipeline", "titan_warehouse"], env=env)
    _run([sys.executable, "-m", "scripts.run_pipeline", "titan_ml"], env=env)
    _verify_ready(api_base)


def load_env_for_host(env: dict[str, str]) -> None:
    load_env_file(SHOWCASE_ENV_FILE)
    os.environ.update({k: v for k, v in env.items() if k.isupper()})


def _verify_ready(api_base: str) -> None:
    warehouse = _json_get(api_base, "/api/v1/warehouse/status")
    if not warehouse.get("ready"):
        raise SystemExit(f"warehouse not ready: {warehouse!r}")
    runs = _json_get(api_base, "/api/v1/quality/runs?limit=40")
    publication = warehouse.get("warehouse_publication_id")
    matched = next(
        (r for r in runs.get("runs", []) if r.get("warehouse_publication_id") == publication), None
    )
    if not matched or matched.get("status") != "passed":
        raise SystemExit(f"quality gate not passed for publication {publication}: {matched!r}")
    stats = _json_get(api_base, "/api/v1/ingestion/stats")
    if stats.get("logical_orders", 0) < 1:
        raise SystemExit(f"no persisted logical orders in ingestion stats: {stats!r}")
    models = _json_get(api_base, "/api/v1/ml/models?limit=8")
    if not models.get("models"):
        raise SystemExit("no ML model evaluation rows recorded")
    print("verification passed", flush=True)


def _json_get(api_base: str, path: str) -> dict[str, Any]:
    _, entry = _fetch(api_base, "GET", path)
    body = json.loads(entry["body"])
    if not isinstance(body, dict):
        raise SystemExit(f"expected JSON object from {path}, got {type(body).__name__}")
    return body


def _record_responses(
    api_base: str, manifest_spec: dict[str, Any]
) -> tuple[dict[str, dict[str, Any]], list[str]]:
    responses: dict[str, dict[str, Any]] = {}
    import_ids: list[str] = []
    for item in manifest_spec["endpoints"]:
        method = item["method"]
        path = item["path"]
        if "queryVariants" in item:
            for query in item["queryVariants"]:
                key, entry = _fetch(api_base, method, path, query)
                responses[key] = entry
            continue
        query = item.get("query")
        key, entry = _fetch(api_base, method, path, query)
        responses[key] = entry
        if path == "/api/v1/ingestion/imports":
            body = json.loads(entry["body"])
            import_ids = [
                str(row.get("import_id") or row.get("id"))
                for row in body.get("items", [])
                if row.get("import_id") or row.get("id")
            ]
    return responses, import_ids


def _fetch(
    api_base: str,
    method: str,
    path: str,
    query: dict[str, Any] | None = None,
) -> tuple[str, dict[str, Any]]:
    query_string = f"?{_stable_query(query)}" if query else ""
    url = f"{api_base}{path}{query_string}"
    headers: dict[str, str] = {}
    token = os.environ.get("TITAN_READ_TOKEN")
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            body = response.read().decode()
            key = f"{method.upper()} {path}{query_string}"
            return key, {"status": response.status, "body": body}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode()
        key = f"{method.upper()} {path}{query_string}"
        return key, {"status": exc.code, "body": body}


def _export_replay_bundle() -> str:
    env = _compose_env()
    database_url = env.get(
        "DATABASE_URL", "postgresql+psycopg://titan:titan_dev_password@127.0.0.1:25435/titan"
    )
    # Normalize SQLAlchemy URL for psycopg connection string
    dsn = database_url.replace("postgresql+psycopg://", "postgresql://")
    import psycopg

    lines: list[str] = []
    with psycopg.connect(dsn) as conn, conn.cursor() as cur:
        cur.execute(
            """
                SELECT event_id::text, event_type, disposition, kafka_topic, kafka_partition,
                       kafka_offset, ingested_at::text, event_envelope::text
                FROM commerce_events
                ORDER BY ingested_at ASC
                LIMIT 800
                """
        )
        for row in cur.fetchall():
            lines.append(
                json.dumps(
                    {
                        "event_id": row[0],
                        "event_type": row[1],
                        "disposition": row[2],
                        "kafka_topic": row[3],
                        "kafka_partition": row[4],
                        "kafka_offset": row[5],
                        "ingested_at": row[6],
                        "envelope": json.loads(row[7]) if row[7] else None,
                    },
                    default=str,
                )
            )
    if not lines:
        raise SystemExit("replay export found zero commerce_events rows")
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    main()
