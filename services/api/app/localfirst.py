"""Opt-in bridge to the existing Windows UpexNote Local First worker.

Never enabled on the VPS or when APP_ENV=production. The worker itself
retrieves its own keys using Windows keyring, without moving secrets.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import subprocess
import tempfile

from fastapi import HTTPException

MAX_LOCAL_MEDIA_BYTES = 1024 * 1024 * 1024  # streamed locally, max 1 GB

def worker_paths() -> tuple[Path, Path] | None:
    if os.getenv("APP_ENV", "development") == "production":
        return None
    if os.getenv("UPEXNOTE_LOCALFIRST_BRIDGE", "").lower() != "true":
        return None
    root = Path(os.getenv("UPEXNOTE_LOCALFIRST_WORKER_ROOT", ""))
    python = Path(os.getenv("UPEXNOTE_LOCALFIRST_PYTHON", ""))
    if not (root / "transcription" / "registry.py").is_file() or not python.is_file():
        return None
    return root.resolve(), python.resolve()


def enabled() -> bool:
    return worker_paths() is not None


def call(action: str, *, timeout: int = 30, **data) -> dict:
    paths = worker_paths()
    if paths is None:
        raise HTTPException(503, "A ligação com o UpexNote Desktop não está ativa neste computador.")
    worker, python = paths
    # The subprocess inherits only what it needs to read the CURRENT user's
    # Windows credential vault. It never receives Web session secrets or keys.
    allowed = ("PATH", "APPDATA", "LOCALAPPDATA", "USERPROFILE", "SYSTEMROOT",
               "HOMEDRIVE", "HOMEPATH", "TEMP", "TMP", "PROGRAMDATA")
    env = {k: os.environ[k] for k in allowed if k in os.environ}
    env["UPEXNOTE_LOCALFIRST_WORKER_ROOT"] = str(worker)
    runner = Path(__file__).with_name("localfirst_runner.py")
    try:
        completed = subprocess.run(
            [str(python), str(runner)], input=json.dumps({"action": action, **data}),
            text=True, encoding="utf-8", errors="replace",
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            env=env, timeout=timeout, check=False,
        )
        message = json.loads(completed.stdout)
        if completed.returncode != 0 or not message.get("ok"):
            raise ValueError("Local First processing failed")
        return message["result"]
    except (OSError, ValueError, json.JSONDecodeError, subprocess.TimeoutExpired) as exc:
        raise HTTPException(502, "O motor Local First não concluiu a operação. Verifique o provedor e o arquivo.") from exc


def engines() -> dict:
    return call("engines", timeout=30)


def pick_destination() -> dict:
    # Interactive native Windows dialog, called only by an authenticated
    # loopback browser action. No Desktop settings or files are changed.
    return call("pick-destination", timeout=300)


def update_settings(directory: str, organize: bool) -> dict:
    return call("settings-update", directory=directory, organize=organize, timeout=30)


def update_credential(name: str, secret: str) -> dict:
    # Value travels through child-process stdin only, never argv or logs.
    if not name.endswith("_API_KEY"):
        raise HTTPException(422, "Tipo de credencial não permitido.")
    return call("credential-update", name=name, secret=secret, timeout=30)


def transcribe_file(path: Path, engine: str, destination: str | None = None) -> dict:
    """Transcribe to an optional per-run folder, leaving Desktop defaults intact."""
    if not path.is_file():
        raise HTTPException(422, "Arquivo local não encontrado.")
    if path.stat().st_size > MAX_LOCAL_MEDIA_BYTES:
        raise HTTPException(413, "Arquivo maior que o limite local de 1 GB.")
    if destination:
        folder = Path(destination).expanduser()
        # Fail before any paid provider call when a chosen folder is missing.
        if not folder.is_absolute() or not folder.is_dir():
            raise HTTPException(422, "A pasta escolhida não existe ou não está acessível.")
        destination = str(folder.resolve(strict=True))
        # Prove this exact folder is writable BEFORE charging for the STT.
        try:
            with tempfile.NamedTemporaryFile(
                prefix=".upexnote-destination-check-", dir=destination, delete=True
            ):
                pass
        except OSError as exc:
            raise HTTPException(422, "Não é possível gravar na pasta escolhida.") from exc
    return call("transcribe", file=str(path), engine=engine,
                destination=destination, timeout=1800)


def transcribe(filename: str, data: bytes, engine: str) -> dict:
    """Compatibility helper for small local requests."""
    if len(data) > MAX_LOCAL_MEDIA_BYTES:
        raise HTTPException(413, "Arquivo maior que o limite local de 1 GB.")
    safe_name = Path(filename.replace("\\", "/")).name
    with tempfile.TemporaryDirectory(prefix="upexnote-local-qa-") as td:
        source = Path(td) / safe_name
        source.write_bytes(data)
        return transcribe_file(source, engine)


def format_text(text: str, engine: str, profile: str) -> dict:
    return call("format", engine=engine, profile=profile, text=text, timeout=300)
