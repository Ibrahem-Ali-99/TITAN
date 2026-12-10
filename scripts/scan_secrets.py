"""Fail when a tracked file contains a private key or a cloud access-key prefix."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP = {".git", ".venv", "node_modules"}
MARKERS = ("BEGIN PRIVATE KEY", "BEGIN RSA PRIVATE KEY", "AKIA")
ENV_EXAMPLES = {".env.example", ".env.clone.example", ".env.showcase.example"}
FIXTURE_FORBIDDEN = (
    "Bearer ",
    "titan_dev_password",
    "TITAN_READ_TOKEN",
    "TITAN_WRITE_TOKEN",
    "TITAN_ADMIN_TOKEN",
)


def main() -> None:
    for path in ROOT.rglob("*"):
        if not path.is_file() or any(part in SKIP for part in path.parts):
            continue
        _scan_file(path)


def _scan_file(path: Path) -> None:
    if path.name == "scan_secrets.py":
        return
    if path.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".parquet", ".zip"}:
        return
    try:
        text = path.read_text(encoding="utf-8")
    except (UnicodeDecodeError, OSError):
        return
    for marker in MARKERS:
        if marker in text:
            raise SystemExit(f"{path} contains {marker}")
    if (
        "showcase/fixtures" in path.as_posix()
        or "showcase" in path.parts
        and path.suffix == ".json"
    ):
        for marker in FIXTURE_FORBIDDEN:
            if marker in text:
                raise SystemExit(f"{path} contains {marker}")
    if path.name in ENV_EXAMPLES:
        return


if __name__ == "__main__":
    main()
