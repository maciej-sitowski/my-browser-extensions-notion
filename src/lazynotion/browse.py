from __future__ import annotations

import os
import subprocess
import sys
import threading


def open_url(url: str) -> None:
    if not (url or "").strip():
        return
    threading.Thread(target=_open, args=(url.strip(),), daemon=True).start()


def _in_wsl() -> bool:
    if os.environ.get("WSL_DISTRO_NAME"):
        return True
    try:
        return "microsoft" in os.uname().release.lower()
    except OSError:
        return False


def _commands(url: str) -> list[list[str]]:
    if _in_wsl():
        return [
            ["wslview", url],
            ["cmd.exe", "/c", "start", "", url],
            ["explorer.exe", url],
        ]
    if sys.platform == "darwin":
        return [["open", url]]
    if sys.platform == "win32":
        return [["cmd", "/c", "start", "", url]]
    return [["xdg-open", url]]


def _open(url: str) -> None:
    try:
        _spawn(url)
    except OSError:
        import webbrowser

        webbrowser.open(url)


def _spawn(url: str) -> None:
    last_error: OSError | None = None
    for cmd in _commands(url):
        try:
            subprocess.Popen(
                cmd,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                start_new_session=True,
            )
            return
        except OSError as exc:
            last_error = exc
    if last_error is not None:
        raise last_error
    raise OSError("No browser command available.")
