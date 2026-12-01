from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="SCC_",
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str
    database_url_test: str | None = None

    sesion_horas: int = 8
    recordar_dias: int = 7
    max_intentos: int = 5
    bloqueo_minutos: int = 15

    puerto: int = 47821
    frontend_dist: Path | None = None
    cookie_nombre: str = "scc_sesion"


@lru_cache
def get_settings() -> Settings:
    return Settings()  # type: ignore[call-arg]
