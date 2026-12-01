"""Arranca la API local y abre la ventana de escritorio (WebView2 vía pywebview)."""

import os
import socket
import threading
import time
from pathlib import Path

import uvicorn
import webview

from .config import get_settings
from .main import create_app

TITULO = "Sistema de Control de CGOFP"


def _puerto_disponible(preferido: int) -> int:
    # Un puerto fijo conserva la sesión recordada entre aperturas (la cookie depende del puerto).
    with socket.socket() as s:
        try:
            s.bind(("127.0.0.1", preferido))
            return preferido
        except OSError:
            pass
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> None:
    puerto = _puerto_disponible(get_settings().puerto)
    servidor = uvicorn.Server(uvicorn.Config(create_app(), host="127.0.0.1", port=puerto, log_level="warning"))
    hilo = threading.Thread(target=servidor.run, daemon=True)
    hilo.start()

    limite = time.monotonic() + 15
    while not servidor.started:
        if time.monotonic() > limite or not hilo.is_alive():
            raise SystemExit("No se pudo iniciar el servidor local.")
        time.sleep(0.05)

    datos = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "SistemaControlCGOFP" / "webview"
    datos.mkdir(parents=True, exist_ok=True)

    webview.create_window(TITULO, f"http://127.0.0.1:{puerto}/", width=1440, height=900, min_size=(1024, 680))
    webview.start(private_mode=False, storage_path=str(datos))

    servidor.should_exit = True
    hilo.join(timeout=5)


if __name__ == "__main__":
    main()
