from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

import tomllib


def _env_config() -> Path | None:
    override = os.environ.get("LAZYNOTION_CONFIG")
    if override:
        return Path(override).expanduser()
    return None


def _named_tomls(directory: Path) -> list[Path]:
    return [directory / "lazynotion.toml", directory / ".lazynotion.toml"]


def _program_root() -> Path | None:
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "pyproject.toml").is_file() and (
            (parent / "src" / "lazynotion").is_dir() or (parent / "lazynotion").is_dir()
        ):
            return parent
    return None


def _xdg_config_path() -> Path:
    return Path.home() / ".config" / "lazynotion" / "config.toml"


def secrets_path() -> Path:
    return Path.home() / ".config" / "lazynotion" / "secrets.toml"


def _config_paths() -> list[Path]:
    env = _env_config()
    if env is not None:
        return [env]
    paths = [_xdg_config_path(), *_named_tomls(Path.cwd().resolve())]
    root = _program_root()
    if root is not None:
        paths.extend(_named_tomls(root))
    return paths


@dataclass
class Settings:
    token: str = ""
    task_database_id: str = ""
    para_database_id: str = ""
    notes_database_id: str = ""
    mock: bool = False

    @property
    def can_use_live(self) -> bool:
        return bool(self.token and self.task_database_id)


def load_settings(*, mock_flag: bool | None = None) -> Settings:
    data: dict = {}
    for path in _config_paths():
        if path.exists():
            data.update(tomllib.loads(path.read_text(encoding="utf-8")))
    secrets: dict = {}
    if secrets_path().exists():
        secrets = tomllib.loads(secrets_path().read_text(encoding="utf-8"))

    token = (
        os.environ.get("NOTION_TOKEN")
        or os.environ.get("LAZYNOTION_TOKEN")
        or str(secrets.get("token") or "")
    )
    settings = Settings(
        token=token,
        task_database_id=str(data.get("task_database_id") or data.get("database_id") or ""),
        para_database_id=str(data.get("para_database_id") or ""),
        notes_database_id=str(data.get("notes_database_id") or ""),
        mock=bool(data.get("mock", False)),
    )
    if mock_flag is True:
        settings.mock = True
    elif mock_flag is False:
        settings.mock = not settings.can_use_live
    elif not settings.can_use_live:
        settings.mock = True
    else:
        settings.mock = False
    return settings


def writable_config_path() -> Path:
    env = _env_config()
    if env is not None:
        return env
    root = _program_root()
    if root is not None:
        for path in _named_tomls(root):
            if path.exists():
                return path
        return root / "lazynotion.toml"
    for path in _named_tomls(Path.cwd()):
        if path.exists():
            return path
    return _xdg_config_path()


def save_settings(settings: Settings, *, persist_token: bool = False) -> Path:
    path = writable_config_path()
    existing: dict = {}
    if path.exists():
        existing = tomllib.loads(path.read_text(encoding="utf-8"))
    existing["task_database_id"] = settings.task_database_id
    existing["para_database_id"] = settings.para_database_id
    existing["notes_database_id"] = settings.notes_database_id
    existing["mock"] = bool(settings.mock)
    existing.pop("token", None)
    existing.pop("database_id", None)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(_dump_toml(existing), encoding="utf-8")
    if persist_token and settings.token:
        _write_secrets(settings.token)
    return path


def _write_secrets(token: str) -> None:
    path = secrets_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f'token = "{_escape(token)}"\n', encoding="utf-8")
    try:
        path.chmod(0o600)
    except OSError:
        pass


def mask_token(token: str) -> str:
    if not token or len(token) < 10:
        return "(not set)"
    return f"{token[:6]}...{token[-4:]}"


def _dump_toml(data: dict) -> str:
    order = ("task_database_id", "para_database_id", "notes_database_id", "mock")
    lines = ["# lazynotion settings", "# token is not stored here", ""]
    for key in order:
        if key not in data or data[key] in ("", None):
            continue
        lines.append(f"{key} = {_toml_literal(data[key])}")
    lines.append("")
    return "\n".join(lines)


def _toml_literal(value: object) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    text = str(value).replace("\\", "\\\\").replace('"', '\\"')
    return f'"{text}"'


def _escape(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"')
