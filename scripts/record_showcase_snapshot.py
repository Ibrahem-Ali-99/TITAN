"""Record API fixtures for the static GitHub Pages showcase.

Requires an isolated Compose stack (default: COMPOSE_PROJECT_NAME=titan-showcase).
Generates forecasting profile history, seeds REST/CSV/replay operational history,
runs a controlled quality failure that preserves the prior publication, then
records a healthy final warehouse and event replay bundle.
"""

from __future__ import annotations

import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import UTC, datetime, timedelta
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
CSV_HEADER = (
    "event_type,occurred_at,order_id,customer_id,currency,product_id,quantity,"
    "unit_price,payment_id,amount,payment_method,quantity_on_hand,inventory_delta,warehouse_id"
)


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
    quality = normalized_responses["GET /api/v1/quality/runs?limit=40"]["body"]
    failed_quality = any(run.get("status") == "failed" for run in quality.get("runs", []))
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
            "Isolated Compose demonstration workspace: forecasting commerce history, "
            "REST/CSV import and protected-replay evidence, controlled quality-gate failure "
            "that preserves the prior warehouse publication, then a healthy republish with ML. "
            "Hosted console serves recorded API responses and an event-replay bundle."
        ),
        "lifecycle": {
            "quality_failure_retained": failed_quality,
            "imports": len(
                normalized_responses.get("GET /api/v1/ingestion/imports?limit=20", {})
                .get("body", {})
                .get("items", [])
            ),
            "replays": len(
                normalized_responses.get("GET /api/v1/ingestion/replays?limit=20", {})
                .get("body", {})
                .get("items", [])
            ),
        },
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


def _tokens(env: dict[str, str]) -> tuple[str, str, str]:
    return (
        env.get("TITAN_READ_TOKEN", "showcase_local_read_only"),
        env.get("TITAN_WRITE_TOKEN", "showcase_local_write_only"),
        env.get("TITAN_ADMIN_TOKEN", "showcase_local_admin_only"),
    )


def _run(cmd: list[str], *, env: dict[str, str] | None = None, check: bool = True) -> None:
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, cwd=ROOT, env=env or os.environ, check=check)


def _pipeline_run(module: str, *, env: dict[str, str], check: bool = True) -> None:
    """Run warehouse/ML modules with the orchestration dependency group (pyarrow, dbt)."""
    _run(
        ["uv", "run", "--group", "orchestration", "python", "-m", "scripts.run_pipeline", module],
        env=env,
        check=check,
    )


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
    _pipeline_run("titan_warehouse", env=env)
    first_publication = _json_get(api_base, "/api/v1/warehouse/status").get(
        "warehouse_publication_id"
    )
    if not first_publication:
        raise SystemExit("first warehouse publication missing")

    _seed_operational_history(api_base, env)
    _run(compose + ["--profile", "processing", "run", "--rm", "spark-bronze"], env=env)
    _run(compose + ["--profile", "processing", "run", "--rm", "spark-silver"], env=env)

    inject_env = dict(env)
    inject_env["TITAN_QUALITY_INJECT"] = "revenue_mismatch"
    print("+ quality inject revenue_mismatch (expect failure)", flush=True)
    _pipeline_run("titan_warehouse", env=inject_env, check=False)
    after_inject = _json_get(api_base, "/api/v1/warehouse/status")
    if after_inject.get("warehouse_publication_id") != first_publication:
        raise SystemExit(
            "quality inject replaced the serving publication: "
            f"{first_publication} -> {after_inject.get('warehouse_publication_id')}"
        )
    quality_runs = _json_get(api_base, "/api/v1/quality/runs?limit=40")
    if not any(run.get("status") == "failed" for run in quality_runs.get("runs", [])):
        raise SystemExit(f"expected failed quality run after inject: {quality_runs!r}")

    clean_env = dict(env)
    clean_env.pop("TITAN_QUALITY_INJECT", None)
    _pipeline_run("titan_warehouse", env=clean_env)
    _pipeline_run("titan_ml", env=clean_env)
    final = _json_get(api_base, "/api/v1/warehouse/status")
    if not final.get("ready") or final.get("warehouse_publication_id") == first_publication:
        raise SystemExit(f"expected new healthy publication after recovery: {final!r}")
    _verify_ready(api_base)


def load_env_for_host(env: dict[str, str]) -> None:
    load_env_file(SHOWCASE_ENV_FILE)
    os.environ.update({k: v for k, v in env.items() if k.isupper()})


def _seed_operational_history(api_base: str, env: dict[str, str]) -> None:
    """Create REST, CSV, quarantine, and protected-replay evidence via the live API."""
    _read, write, admin = _tokens(env)
    now = datetime.now(UTC)
    token = uuid.uuid4().hex[:8]

    # Valid REST orders across currencies
    for index, currency in enumerate(("EUR", "GBP", "USD")):
        order_id = f"ord_showrst{token}{index}"
        event = {
            "event_id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"showcase-rest-{token}-{index}")),
            "event_type": "order_created",
            "schema_version": 1,
            "occurred_at": (now - timedelta(hours=6 - index)).isoformat(),
            "produced_at": (now - timedelta(hours=6 - index, seconds=-2)).isoformat(),
            "source": "showcase.rest",
            "payload": {
                "order_id": order_id,
                "customer_id": f"cus_showrst{token}{index}",
                "currency": currency,
                "items": [
                    {
                        "product_id": f"prd_showrst{token}{index}",
                        "quantity": 1 + index,
                        "unit_price": "24.50",
                    }
                ],
                "total_amount": f"{(1 + index) * 24.50:.2f}",
            },
        }
        _api_post_json(api_base, "/api/v1/ingestion/events", event, token=write)
        # Idempotent duplicate publish of first event
        if index == 0:
            _api_post_json(api_base, "/api/v1/ingestion/events", event, token=write)

    # Rejected REST payload (invalid currency)
    rejected = {
        "event_id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"showcase-rest-bad-{token}")),
        "event_type": "order_created",
        "schema_version": 1,
        "occurred_at": now.isoformat(),
        "produced_at": now.isoformat(),
        "source": "showcase.rest",
        "payload": {
            "order_id": f"ord_showbad{token}",
            "customer_id": f"cus_showbad{token}",
            "currency": "YYY",
            "items": [{"product_id": f"prd_showbad{token}", "quantity": 1, "unit_price": "9.00"}],
            "total_amount": "9.00",
        },
    }
    _api_post_json(api_base, "/api/v1/ingestion/events", rejected, token=write, allow_error=True)

    # CSV: mixed accepted + rejected rows
    csv_mixed = (
        CSV_HEADER
        + "\n"
        + f"order_created,{(now - timedelta(days=1)).strftime('%Y-%m-%dT12:00:00+00:00')},"
        + f"ord_showcsv{token}1,cus_showcsv{token}1,EUR,prd_showcsv{token}1,2,18.00,,,,,,\n"
        + f"order_created,not-a-date,ord_showcsv{token}2,cus_showcsv{token}2,EUR,"
        + f"prd_showcsv{token}2,1,4.00,,,,,,\n"
        + f"payment_completed,{(now - timedelta(days=1)).strftime('%Y-%m-%dT12:05:00+00:00')},"
        + f"ord_showcsv{token}1,cus_showcsv{token}1,EUR,,,,"
        + f"pay_showcsv{token}1,36.00,card,,,\n"
    )
    mixed_import = _api_post_csv(api_base, csv_mixed.encode(), token=write)
    _wait_import(api_base, str(mixed_import["import_id"]), token=_read)

    # CSV: header failure (file-level rejected import)
    bad_headers = b"order_id,amount\nord_x,1\n"
    _api_post_csv(api_base, bad_headers, token=write, allow_error=True)

    # Quarantine via malformed Kafka value, then protected replays
    bootstrap = env.get("KAFKA_BOOTSTRAP_SERVERS", "127.0.0.1:29092")
    from titan_messaging.producer import connect_producer

    producer = connect_producer(bootstrap)
    producer.produce(
        "titan.commerce.order-events",
        key=f"ord_showq{token}".encode(),
        value=b"not-json",
    )
    remaining = producer.flush(30)
    if remaining:
        raise SystemExit("malformed quarantine produce did not flush")
    quarantine_id = _wait_quarantine(api_base, token=_read)

    refused = _api_post_json(
        api_base,
        "/api/v1/ingestion/replays",
        {"quarantine_ids": [quarantine_id]},
        token=admin,
    )
    refused_items = refused.get("items") or []
    if not any(item.get("outcome") == "refused" for item in refused_items):
        print(f"warn: unexpected refuse payload: {refused!r}", flush=True)

    replacement_event = {
        "event_id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"showcase-replace-{token}")),
        "event_type": "order_created",
        "schema_version": 1,
        "occurred_at": (now - timedelta(hours=2)).isoformat(),
        "produced_at": now.isoformat(),
        "source": "showcase.replay-replacement",
        "payload": {
            "order_id": f"ord_showrep{token}",
            "customer_id": f"cus_showrep{token}",
            "currency": "USD",
            "items": [{"product_id": f"prd_showrep{token}", "quantity": 1, "unit_price": "15.00"}],
            "total_amount": "15.00",
        },
    }
    _api_post_json(
        api_base,
        "/api/v1/ingestion/replays",
        {"quarantine_ids": [quarantine_id], "replacement": replacement_event},
        token=admin,
    )
    _wait_event(api_base, str(replacement_event["event_id"]), token=_read)

    # Idempotent replay of an already-persisted REST event
    first_rest_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"showcase-rest-{token}-0"))
    _wait_event(api_base, first_rest_id, token=_read)
    _api_post_json(
        api_base,
        "/api/v1/ingestion/replays",
        {"event_ids": [first_rest_id]},
        token=admin,
    )
    time.sleep(2)


def _api_post_json(
    api_base: str,
    path: str,
    payload: dict[str, Any],
    *,
    token: str,
    allow_error: bool = False,
) -> dict[str, Any]:
    request = urllib.request.Request(
        f"{api_base}{path}",
        data=json.dumps(payload).encode(),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            text = response.read().decode()
            parsed: dict[str, Any] = json.loads(text) if text else {}
            return parsed
    except urllib.error.HTTPError as exc:
        error_text = exc.read().decode()
        if allow_error:
            try:
                failed: dict[str, Any] = (
                    json.loads(error_text) if error_text else {"status": exc.code}
                )
                return failed
            except json.JSONDecodeError:
                return {"status": exc.code, "detail": error_text}
        raise SystemExit(f"POST {path} failed: {exc.code} {error_text}") from exc


def _api_post_csv(
    api_base: str,
    raw: bytes,
    *,
    token: str,
    allow_error: bool = False,
) -> dict[str, Any]:
    boundary = "titan-showcase-boundary"
    body = (
        (
            f"--{boundary}\r\n"
            'Content-Disposition: form-data; name="file"; filename="orders.csv"\r\n'
            "Content-Type: text/csv\r\n\r\n"
        ).encode()
        + raw
        + f"\r\n--{boundary}--\r\n".encode()
    )
    request = urllib.request.Request(
        f"{api_base}/api/v1/ingestion/imports",
        data=body,
        headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}",
            "Authorization": f"Bearer {token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            payload: dict[str, Any] = json.loads(response.read().decode())
            return payload
    except urllib.error.HTTPError as exc:
        error_text = exc.read().decode()
        if allow_error:
            try:
                if error_text:
                    parsed: dict[str, Any] = json.loads(error_text)
                else:
                    parsed = {"status": exc.code}
                return parsed
            except json.JSONDecodeError:
                return {"status": exc.code, "detail": error_text}
        raise SystemExit(f"CSV import failed: {exc.code} {error_text}") from exc


def _wait_import(api_base: str, import_id: str, *, token: str, timeout: float = 120) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        detail = _json_get(api_base, f"/api/v1/ingestion/imports/{import_id}", token=token)
        status = detail.get("status") or detail.get("import", {}).get("status")
        if status in {"completed", "failed", "partial"}:
            return
        # list item shape may put status at top level after enrich
        if detail.get("accepted_rows") is not None and status not in {None, "queued", "publishing"}:
            return
        time.sleep(1.5)
    raise SystemExit(f"import {import_id} did not finish")


def _wait_quarantine(api_base: str, *, token: str, timeout: float = 90) -> int:
    deadline = time.time() + timeout
    while time.time() < deadline:
        body = _json_get(api_base, "/api/v1/ingestion/quarantine?limit=50", token=token)
        items = body.get("items") or []
        for item in items:
            if item.get("reason_code") or item.get("raw_payload") or item.get("id"):
                return int(item["id"])
        time.sleep(1.5)
    raise SystemExit("quarantine record not observed")


def _wait_event(api_base: str, event_id: str, *, token: str, timeout: float = 90) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        recent = _json_get(api_base, "/api/v1/events/recent?limit=100", token=token)
        events = recent.get("events") or recent.get("items") or []
        if any(str(event.get("event_id")) == event_id for event in events):
            return
        # also check by scanning stats growth; fall through
        time.sleep(1.5)
    # Soft wait: some recent windows may not include older ids; continue
    print(f"warn: event {event_id} not seen in recent window", flush=True)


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
    if not any(r.get("status") == "failed" for r in runs.get("runs", [])):
        raise SystemExit("expected historical failed quality run in showcase fixtures")
    stats = _json_get(api_base, "/api/v1/ingestion/stats")
    if stats.get("logical_orders", 0) < 1:
        raise SystemExit(f"no persisted logical orders in ingestion stats: {stats!r}")
    imports = _json_get(api_base, "/api/v1/ingestion/imports?limit=20")
    if not imports.get("items"):
        raise SystemExit("expected CSV import history in showcase fixtures")
    submissions = _json_get(api_base, "/api/v1/ingestion/submissions?limit=20")
    if not submissions.get("items"):
        raise SystemExit("expected REST submission history in showcase fixtures")
    replays = _json_get(api_base, "/api/v1/ingestion/replays?limit=20")
    if not replays.get("items"):
        raise SystemExit("expected protected replay audit history in showcase fixtures")
    models = _json_get(api_base, "/api/v1/ml/models?limit=8")
    if not models.get("models"):
        raise SystemExit("no ML model evaluation rows recorded")
    print("verification passed", flush=True)


def _json_get(api_base: str, path: str, token: str | None = None) -> dict[str, Any]:
    _, entry = _fetch(api_base, "GET", path, token=token)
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
    token: str | None = None,
) -> tuple[str, dict[str, Any]]:
    query_string = f"?{_stable_query(query)}" if query else ""
    url = f"{api_base}{path}{query_string}"
    headers: dict[str, str] = {}
    bearer = token or os.environ.get("TITAN_READ_TOKEN")
    if bearer:
        headers["Authorization"] = f"Bearer {bearer}"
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
