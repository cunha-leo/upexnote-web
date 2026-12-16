"""Run existing UpexNote Desktop engines in the Windows user context.

Local-only child process. Imports Desktop worker registry and keyring.
Never returns API keys or writes them to files/logs/command-line arguments.
No new credential store and no production/VPS access.
"""
from __future__ import annotations

import contextlib
import io
import json
import os
from pathlib import Path
import sys
import time
from datetime import date

STAGE = 'initial'

def main() -> int:
    global STAGE
    worker = Path(os.environ["UPEXNOTE_LOCALFIRST_WORKER_ROOT"]).resolve()
    if not (worker / "transcription" / "registry.py").is_file():
        raise RuntimeError("Local First worker indisponível.")
    sys.path.insert(0, str(worker))
    from transcription.registry import ENGINES, FORMAT_ENGINES
    from transcription.credentials import get_key, set_key, KNOWN_KEYS
    from transcription import paths

    request = json.load(sys.stdin)
    action = request.get("action")
    result = {}
    if action == "engines":
        result = {
            "transcription": [
                {"id": k, "provider": v["provider"], "model": v["model"],
                 "label": v["label"], "info": v.get("info", ""),
                 "recommended": bool(v.get("recommended", v.get("primary", False))),
                 "ready": bool(get_key(v["key_name"]))}
                for k, v in ENGINES.items()
            ],
            "formatting": [
                {"id": k, "provider": v["provider"], "model": v["model"],
                 "label": v["label"], "info": v.get("info", ""),
                 "recommended": bool(v.get("recommended", False)),
                 "ready": bool(get_key(v["key_name"]))}
                for k, v in FORMAT_ENGINES.items()
            ],
            "credentials": [
                {"name": k, "ready": bool(get_key(k))}
                for k in KNOWN_KEYS if k.endswith("_API_KEY")
            ],
            "storage": {
                "mode": "local-first",
                "directory": str(paths.effective_storage_dir()),
                "directory_available": paths.effective_storage_dir().is_dir(),
                "fallback_directory": str(paths.TRANSCRIPTS_DIR),
                "default_directory": str(paths.TRANSCRIPTS_DIR),
                "organize": paths.organize_by_day_engine(),
                "telemetry": bool(paths.load_settings().get("telemetry_consent", False)),
            }
        }
    elif action == "credential-update":
        name = request.get("name")
        secret = request.get("secret")
        if name not in KNOWN_KEYS or not isinstance(name, str) or not name.endswith("_API_KEY"):
            raise ValueError("Credencial não autorizada")
        if not isinstance(secret, str) or not (1 <= len(secret) <= 2048):
            raise ValueError("Valor inválido")
        # Native Desktop vault only. Never print/store in app files or response.
        set_key(name, secret)
        result = {"name": name, "ready": bool(get_key(name))}
    elif action == "settings-update":
        requested = request.get("directory", "")
        if not isinstance(requested, str) or len(requested) > 500:
            raise ValueError("Pasta inválida.")
        destination = Path(requested).expanduser()
        if not destination.is_absolute() or not destination.is_dir():
            raise ValueError("Use uma pasta existente.")
        if not isinstance(request.get("organize"), bool):
            raise ValueError("Organização inválida.")
        settings = paths.load_settings()
        settings["storage_dir"] = str(destination)
        settings["organize_by_day_engine"] = request["organize"]
        paths.save_settings(settings)
        result = {"directory": str(paths.effective_storage_dir()),
                  "organize": paths.organize_by_day_engine()}
    elif action == "pick-destination":
        # Native Windows directory dialog, not Chromium's restrictive
        # File System Access picker. No change to Desktop default settings.
        if os.name != "nt":
            raise RuntimeError("Folder picker is available only on Windows.")
        import tkinter as tk
        from tkinter import filedialog
        root = tk.Tk()
        root.withdraw()
        try:
            root.attributes("-topmost", True)
            current = paths.effective_storage_dir()
            starting = current if current.is_dir() else Path.home()
            if not current.is_dir():
                for candidate in (Path.home() / "OneDrive" / "Desktop",
                                  Path.home() / "Desktop"):
                    if candidate.is_dir():
                        starting = candidate
                        break
            root.update()
            chosen = filedialog.askdirectory(
                title="Guardar o transcript em…",
                initialdir=str(starting),
                mustexist=True,
                parent=root,
            )
            result = {"directory": str(Path(chosen).resolve()) if chosen else None,
                      "cancelled": not bool(chosen)}
        finally:
            root.destroy()
    elif action == "transcribe":
        engine_id = request.get("engine", "")
        engine = ENGINES.get(engine_id)
        if engine is None:
            raise ValueError("Motor de transcrição não cadastrado no Local First.")
        key = get_key(engine["key_name"])
        if not key:
            raise ValueError("Credencial do motor não configurada no Windows.")
        path = Path(request["file"])
        if not path.is_file():
            raise ValueError("Arquivo de entrada não encontrado.")
        # Exactly the Desktop's --dest behaviour: explicit destination
        # wins for this single transcription, without altering settings
        # and without creating day/engine subfolders.
        requested = request.get("destination")
        if requested is not None and (not isinstance(requested, str) or len(requested) > 500):
            raise ValueError("Destino inválido.")
        fallback_used = False
        selected_destination = None
        if requested:
            selected_destination = Path(requested).expanduser()
            if not selected_destination.is_absolute() or not selected_destination.is_dir():
                raise ValueError("A pasta escolhida não está acessível.")
            selected_destination = selected_destination.resolve(strict=True)
            paths.set_dest_override(selected_destination)
        else:
            target = paths.effective_storage_dir()
            fallback_used = not target.is_dir()
            if fallback_used:
                fallback = paths.TRANSCRIPTS_DIR
                if paths.organize_by_day_engine():
                    fallback = fallback / date.today().isoformat() / engine_id
                fallback.mkdir(parents=True, exist_ok=True)
                paths.set_dest_override(fallback)
        STAGE = "assemblyai-engine-call"
        started = time.monotonic()
        with contextlib.redirect_stdout(io.StringIO()):
            value = engine["run"](str(path), key, log=lambda _: None)
        processing_s = round(time.monotonic() - started, 1)
        STAGE = "assemblyai-engine-validation"
        if not value.get("ok"):
            raise ValueError("A transcrição não passou na validação do motor.")
        STAGE = "read-local-raw-clean"
        raw_path = Path(value["raw_path"])
        clean_path = Path(value["clean_path"])
        if not raw_path.is_file() or not clean_path.is_file():
            raise RuntimeError("RAW e CLEAN não foram gravados pelo motor.")
        if selected_destination is not None:
            # Verify both artifacts are directly in the selected directory,
            # not in a day/engine subfolder or a fallback location.
            if raw_path.resolve().parent != selected_destination or clean_path.resolve().parent != selected_destination:
                raise RuntimeError("O motor não respeitou o destino escolhido.")
        raw_text = raw_path.read_text(encoding="utf-8")
        clean_text = clean_path.read_text(encoding="utf-8")
        result = {
            "raw": raw_text,
            "clean": clean_text,
            "engine": engine_id,
            "provider": engine["provider"],
            "model": engine["model"],
            "language": value.get("language"),
            "duration_s": value.get("duration_s"),
            "cost_usd": value.get("cost"),
            "processing_s": processing_s,
            "transcription_saved_local": True,
            "clean_path": str(clean_path),
            "storage_fallback": fallback_used,
            "destination_selected": selected_destination is not None,
        }
        paths.set_dest_override(None)
    elif action == "format":
        engine_id = request.get("engine", "")
        engine = FORMAT_ENGINES.get(engine_id)
        if engine is None:
            raise ValueError("Motor de formatação não cadastrado no Local First.")
        key = get_key(engine["key_name"])
        if not key:
            raise ValueError("Credencial do motor não configurada no Windows.")
        profile = request.get("profile")
        from transcription.formatting import PROFILES
        if profile not in PROFILES:
            raise ValueError("Perfil de formatação indisponível.")
        source = request.get("text", "")
        if not isinstance(source, str) or not source.strip() or len(source) > 65000:
            raise ValueError("Texto vazio ou grande demais para a prévia.")
        with contextlib.redirect_stdout(io.StringIO()):
            value = engine["run"](source, key, profile=profile, log=lambda _: None)
        if not value.get("ok"):
            raise ValueError("O motor não concluiu a formatação. Consulte a configuração do provedor.")
        result = {"document": value["document"], "provider": engine["provider"],
                  "engine": engine_id, "model": engine["model"],
                  "profile": profile, "usage": value.get("usage", {})}
    else:
        raise ValueError("Ação não autorizada.")
    STAGE = 'serialize-json'
    sys.stdout.write(json.dumps({"ok": True, "result": result}, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        # Only stage and exception *class* for diagnosing local QA; no error
        # string, input, provider response, file contents or secret value.
        sys.stdout.write(json.dumps({"ok": False, "error": "Motor Local First indisponível ou operação não concluída.",
                                     "stage": STAGE, "error_class": type(exc).__name__}))
        raise SystemExit(2)
