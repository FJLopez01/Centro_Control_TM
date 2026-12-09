"""Ejecuta los archivos de db/sql dentro de la transacción de Alembic.

Se usa el cursor de psycopg directamente y sin parámetros: así los '%' de los
mensajes de RAISE y los ':' de los casts no se interpretan como marcadores.
"""
from __future__ import annotations

from pathlib import Path

from alembic import op

CARPETA_SQL = Path(__file__).resolve().parent.parent / "sql"

# Líneas de control de transacción que traen algunos archivos para usarse con psql;
# dentro de Alembic la transacción la maneja la migración.
_CONTROL = {"BEGIN;", "COMMIT;"}


def leer_sql(nombre: str) -> str:
    texto = (CARPETA_SQL / nombre).read_text(encoding="utf-8")
    lineas = [l for l in texto.splitlines() if l.strip() not in _CONTROL]
    for l in lineas:
        if l.lstrip().startswith("\\"):
            raise ValueError(f"{nombre} contiene un metacomando de psql ({l.strip()}); no se puede migrar")
    return "\n".join(lineas)


def ejecutar_sql(nombre_o_sql: str) -> None:
    """Ejecuta un archivo de db/sql (si termina en .sql) o un bloque de SQL literal."""
    sql = leer_sql(nombre_o_sql) if nombre_o_sql.endswith(".sql") else nombre_o_sql
    cursor = op.get_bind().connection.dbapi_connection.cursor()
    try:
        cursor.execute(sql)
    finally:
        cursor.close()
