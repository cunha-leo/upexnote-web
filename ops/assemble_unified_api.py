"""Synchronize canonical Web API Python code into an isolated UpexNote API worktree.

The Web repo owns the SaaS code; the central API can mount it in its existing
FastAPI process. No network, secrets, DB connection or deployment.
Usage:
    python ops/assemble_unified_api.py C:/Dev/upexnote-saas-integration/services/api
"""
from __future__ import annotations

import hashlib
import json
import shutil
import sys
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / "services" / "api" / "app"
MODULES = ("__init__.py", "db.py", "models.py", "processing.py", "main.py")

def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python ops/assemble_unified_api.py <central-api-folder>", file=sys.stderr)
        return 2
    api_dir = Path(sys.argv[1]).resolve()
    if not (api_dir / "app" / "main.py").is_file() or not (api_dir / "requirements.txt").is_file():
        print("Target is not a checked-out UpexNote central API package.", file=sys.stderr)
        return 2
    destination = api_dir / "app" / "saas"
    destination.mkdir(parents=True, exist_ok=True)
    hashes = {}
    for name in MODULES:
        data = (SOURCE / name).read_bytes()
        hashes[name] = hashlib.sha256(data).hexdigest()
        (destination / name).write_bytes(data)
    bundle = Path(__file__).resolve().parents[1] / "apps" / "web" / "dist"
    if not (bundle / "index.html").is_file() or not (bundle / "assets").is_dir():
        print("The React production build is missing. Run npm run build first.", file=sys.stderr)
        return 2
    target = destination / "static"
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(bundle, target)
    for artifact in target.rglob("*"):
        if artifact.is_file():
            hashes["static/" + artifact.relative_to(target).as_posix()] = hashlib.sha256(artifact.read_bytes()).hexdigest()
    (destination / "SOURCE-PROVENANCE.json").write_text(
        json.dumps({"source": "upexnote-web/services/api/app", "sha256": hashes},
                   indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("SaaS modules + built React assets synchronized into the existing API source tree.")
    print("No database, service, production environment or deployment changed.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
