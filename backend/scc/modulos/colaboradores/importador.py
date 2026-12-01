"""Importación del padrón de RH (copia editable .xlsx) al esquema `personal`.

Hojas que se leen:
- «BASE DE DATOS COLAB.»: personal activo. Si la coordinación de pertenencia no es CGOFP, se registra
  una comisión recibida (origen → CGOFP) sin oficio ni fecha de término.
- «COMISIONADOS»: personal de CGOFP que se desempeña en otra coordinación → comisión enviada.
- «BAJAS»: puede traer varios bloques lado a lado; cada bloque empieza en una columna «Nº DE EMPLEADO».

El padrón es la fuente de verdad al momento de importar: un número de empleado existente se actualiza.
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path
from typing import Any

import openpyxl
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Colaborador, Comision, Importacion

HOJA_ACTIVOS = "BASE DE DATOS COLAB."
HOJA_COMISIONADOS = "COMISIONADOS"
HOJA_BAJAS = "BAJAS"

DENOMINACIONES = {"MAQUINISTA", "INSPECTOR", "ADMIN", "SAB", "CGO"}
SEDES = {"CANCUN": "CAE", "MERIDA": "MET", "PALENQUE": "PAL", "CHETUMAL": "CHE", "S.F. CAMPECHE": "SFC",
         "SAN FRANCISCO DE CAMPECHE": "SFC", "CAMPECHE": "SFC"}
COORDINACIONES = {"CGRMSG": "CGRMySG", "FINANZAS": "CGF", "CGSYCF": "CGSyCF"}
CONTRATOS = {"ESTRUCTURA": "Estructural", "ESTRUCTURAL": "Estructural", "EVENTUAL": "Eventual",
             "COMISION": "Comisión", "COMISIONADO": "Comisión"}
PARTICULAS = {"DE", "DEL", "LA", "LAS", "LOS", "Y", "SAN", "SANTA", "MC", "VAN", "VON"}

# Textos que en el padrón significan «sin dato»: se guardan vacíos y sin aviso.
SIN_DATO = {"N/A", "NA", "N.A.", "PENDIENTE", "SIN DATO", "S/D", "NO APLICA", "-", "--"}
MESES = {"ENERO": 1, "FEBRERO": 2, "MARZO": 3, "ABRIL": 4, "MAYO": 5, "JUNIO": 6, "JULIO": 7, "AGOSTO": 8,
         "SEPTIEMBRE": 9, "SETIEMBRE": 9, "OCTUBRE": 10, "NOVIEMBRE": 11, "DICIEMBRE": 12}
RE_FECHA_TEXTO = re.compile(r"^(\d{1,2}) DE ([A-Z]+) (?:DE|DEL) (\d{4})$")

RE_CURP = re.compile(r"^[A-Z]{4}\d{6}[HM][A-Z]{2}[B-DF-HJ-NP-TV-Z]{3}[A-Z0-9]\d$")
RE_RFC = re.compile(r"^[A-ZÑ&]{4}\d{6}[A-Z0-9]{3}$")


# ---------------------------------------------------------------- utilidades de celda

def sin_acentos(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")


def clave(texto: Any) -> str:
    """Normaliza para comparar: mayúsculas, sin acentos y sin espacios repetidos."""
    return " ".join(sin_acentos(str(texto or "")).upper().split())


def texto(v: Any) -> str | None:
    if v is None:
        return None
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    t = " ".join(str(v).split())
    if clave(t) in SIN_DATO:
        return None
    return t or None


def numero_empleado(v: Any) -> str | None:
    t = texto(v)
    return t if t and t.isdigit() else None


def fecha(v: Any) -> date | None:
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    t = texto(v)
    if not t:
        return None
    for formato in ("%d/%m/%Y", "%d/%m/%y", "%Y-%m-%d", "%d-%m-%Y", "%d.%m.%Y"):
        try:
            return datetime.strptime(t, formato).date()
        except ValueError:
            continue
    m = RE_FECHA_TEXTO.match(clave(t))  # «12 de marzo de 1990»
    if m and m.group(2) in MESES:
        try:
            return date(int(m.group(3)), MESES[m.group(2)], int(m.group(1)))
        except ValueError:
            return None
    return None


def separar_nombre(completo: str) -> tuple[str, str, str | None, list[str]]:
    """«NOMBRE(S) PATERNO MATERNO» → (nombres, paterno, materno, avisos)."""
    p = completo.split()
    avisos: list[str] = []
    if len(p) == 1:
        return p[0], "", None, ["Nombre incompleto: falta separar nombre y apellidos"]
    if len(p) == 2:
        return p[0], p[1], None, ["Sin apellido materno o nombre incompleto"]
    if any(clave(w) in PARTICULAS for w in p[1:]):
        avisos.append("Apellido compuesto: revisar la separación de nombre y apellidos")
    return " ".join(p[:-2]), p[-2], p[-1], avisos


# ---------------------------------------------------------------- lectura del libro

@dataclass
class Registro:
    hoja: str
    fila: int
    datos: dict[str, Any]
    avisos: list[str] = field(default_factory=list)
    comision: dict[str, Any] | None = None


def _bloques(encabezados: list[str]) -> list[tuple[int, int]]:
    """Rangos [inicio, fin) de cada bloque que empieza en una columna de número de empleado."""
    inicios = [i for i, e in enumerate(encabezados) if "EMPLEADO" in clave(e)]
    return [(ini, inicios[k + 1] if k + 1 < len(inicios) else len(encabezados)) for k, ini in enumerate(inicios)]


def _columnas(encabezados: list[str], ini: int, fin: int) -> dict[str, int]:
    return {clave(encabezados[i]): i for i in range(ini, fin) if encabezados[i]}


def _valor(fila: tuple, cols: dict[str, int], *nombres: str) -> Any:
    for n in nombres:
        i = cols.get(clave(n))
        if i is not None and i < len(fila):
            return fila[i]
    return None


def _nombre_completo(fila: tuple, cols: dict[str, int]) -> tuple[str | None, list[str]]:
    """Elige la columna de nombre con acentos; avisa si las dos columnas no coinciden."""
    a = texto(_valor(fila, cols, "NOMBRE DEL COLABORADOR"))
    b = texto(_valor(fila, cols, "NOMBRE"))
    if a and b and clave(a) != clave(b):
        return a, ["Las columnas «NOMBRE» y «NOMBRE DEL COLABORADOR» no coinciden"]
    candidatos = [x for x in (a, b) if x]
    if not candidatos:
        return None, []
    return max(candidatos, key=lambda x: sum(ord(c) > 127 for c in x)), []


def _comunes(fila: tuple, cols: dict[str, int], avisos: list[str]) -> dict[str, Any]:
    d: dict[str, Any] = {}

    den = clave(_valor(fila, cols, "DENOMINACION"))
    d["denominacion"] = den if den in DENOMINACIONES else None

    sede_txt = clave(_valor(fila, cols, "SEDE"))
    d["sede"] = SEDES.get(sede_txt)
    if sede_txt and not d["sede"]:
        avisos.append(f"Sede no reconocida: {sede_txt}")

    gen = clave(_valor(fila, cols, "GENERO"))
    d["genero"] = gen if gen in ("M", "F") else None

    tipo = clave(_valor(fila, cols, "TIPO"))
    d["tipo_personal"] = {"MILITAR": "Militar", "CIVIL": "Civil"}.get(tipo)

    nac_raw = _valor(fila, cols, "FECHA DE NACIMIENTO")
    d["fecha_nacimiento"] = fecha(nac_raw)
    if texto(nac_raw) and not d["fecha_nacimiento"]:
        avisos.append("Fecha de nacimiento con formato no reconocido")

    curp = (texto(_valor(fila, cols, "CURP")) or "").upper().replace(" ", "") or None
    if curp and not RE_CURP.match(curp):
        avisos.append("CURP con estructura no válida")
    d["curp"] = curp[:18] if curp else None

    rfc = (texto(_valor(fila, cols, "RFC")) or "").upper().replace(" ", "") or None
    if rfc and not RE_RFC.match(rfc):
        avisos.append("RFC con estructura no válida")
    d["rfc"] = rfc[:13] if rfc else None

    tel = re.sub(r"\D", "", texto(_valor(fila, cols, "TELEFONO")) or "") or None
    if tel and len(tel) != 10:
        avisos.append("Teléfono sin 10 dígitos")
    d["telefono"] = tel

    correo = (texto(_valor(fila, cols, "CORREO")) or "").lower() or None
    d["correo"] = correo

    d["fecha_ingreso"] = fecha(_valor(fila, cols, "FECHA DE INGRESO"))
    esc = texto(_valor(fila, cols, "ESCALON"))
    d["escalon"] = None if clave(esc) in ("", "N/A", "NA") else esc

    contrato = clave(_valor(fila, cols, "TIPO DE CONTRATO"))
    d["tipo_contrato"] = CONTRATOS.get(contrato)
    d["puesto"] = texto(_valor(fila, cols, "PUESTO"))
    d["nivel_puesto"] = texto(_valor(fila, cols, "NIVEL DEL PUESTO"))
    d["id_rusp"] = texto(_valor(fila, cols, "ID-RUSP"))
    d["grado"] = texto(_valor(fila, cols, "GRADO"))
    d["matricula_militar"] = texto(_valor(fila, cols, "MATRICULA MILITAR"))

    area = clave(_valor(fila, cols, "AREA"))
    d["direccion"] = direccion_de_area(area)
    if area and not d["direccion"]:
        avisos.append(f"Área no reconocida: {area}")

    d["expediente_completo"] = bool(texto(_valor(fila, cols, "EXPEDIENTE")))
    return d


def direccion_de_area(area: str) -> str | None:
    if not area:
        return None
    if "RECURSOS TECNICOS" in area:
        return "dgrt"
    if "PLANEACION Y PROGRAMACION" in area:
        return "dppo"
    if "GESTION DE OPERACIONES" in area:
        return "dgo"
    if area.startswith("COORD"):
        return "coord"
    return None


def coordinacion(valor: Any) -> str | None:
    c = clave(valor)
    if not c:
        return None
    return COORDINACIONES.get(c, texto(valor))


def leer_libro(ruta: Path) -> tuple[list[Registro], list[dict[str, Any]]]:
    """Devuelve los registros válidos y las filas omitidas (sin datos personales en el motivo)."""
    wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    registros: list[Registro] = []
    omitidas: list[dict[str, Any]] = []
    faltan = [h for h in (HOJA_ACTIVOS, HOJA_COMISIONADOS, HOJA_BAJAS) if h not in wb.sheetnames]
    if faltan:
        raise ValueError(f"El libro no tiene las hojas: {', '.join(faltan)}")

    for hoja in (HOJA_ACTIVOS, HOJA_COMISIONADOS, HOJA_BAJAS):
        filas = list(wb[hoja].iter_rows(values_only=True))
        encabezados = [str(c).strip() if c is not None else "" for c in filas[0]]
        for ini, fin in _bloques(encabezados):
            cols = _columnas(encabezados, ini, fin)
            if hoja == HOJA_ACTIVOS or hoja == HOJA_COMISIONADOS:
                cols |= {k: v for k, v in _columnas(encabezados, 0, len(encabezados)).items() if k not in cols}
            for n, fila in enumerate(filas[1:], start=2):
                bloque = fila[ini:fin]
                if not any(c not in (None, "") for c in bloque):
                    continue
                num_raw = fila[ini] if ini < len(fila) else None
                num = numero_empleado(num_raw)
                if not num or not (4 <= len(num) <= 10):
                    omitidas.append({"hoja": hoja, "fila": n, "motivo": "Número de empleado vacío o no válido"})
                    continue
                avisos: list[str] = []
                completo, av_nombre = _nombre_completo(fila, cols)
                avisos += av_nombre
                if not completo:
                    omitidas.append({"hoja": hoja, "fila": n, "motivo": "Sin nombre del colaborador"})
                    continue
                nombres, paterno, materno, av_sep = separar_nombre(completo)
                avisos += av_sep
                datos = _comunes(fila, cols, avisos)
                datos |= {"num_empleado": num, "nombres": nombres, "apellido_paterno": paterno, "apellido_materno": materno}
                reg = Registro(hoja, n, datos, avisos)

                if hoja == HOJA_ACTIVOS:
                    origen = coordinacion(_valor(fila, cols, "COORD. A LA QUE PERTENECEN", "COORD. A LA QUE PERTENECE")) or "CGOFP"
                    datos |= {"coordinacion_origen": origen, "estatus": "Activo", "fecha_baja": None}
                    if origen != "CGOFP":
                        datos["direccion"] = None
                        reg.comision = {"tipo": "recibida", "coordinacion_origen": origen, "coordinacion_destino": "CGOFP",
                                        "fecha_inicio": datos["fecha_ingreso"],
                                        "motivo": f"Personal de {origen} registrado en el padrón de CGOFP."}
                elif hoja == HOJA_COMISIONADOS:
                    destino = coordinacion(_valor(fila, cols, "COORD. EN LA QUE SE DESEMPEÑA"))
                    datos |= {"coordinacion_origen": "CGOFP", "estatus": "Activo", "fecha_baja": None}
                    if not destino:
                        reg.avisos.append("Comisionado sin coordinación de destino")
                    else:
                        reg.comision = {"tipo": "enviada", "coordinacion_origen": "CGOFP", "coordinacion_destino": destino,
                                        "fecha_inicio": datos["fecha_ingreso"],
                                        "motivo": f"Personal de CGOFP que se desempeña en {destino} según el padrón de comisionados."}
                else:
                    origen = coordinacion(_valor(fila, cols, "COORD. DE ORIGEN")) or "CGOFP"
                    baja = fecha(_valor(fila, cols, "FECHA DE BAJA"))
                    if not baja:
                        reg.avisos.append("Baja sin fecha registrada")
                    datos |= {"coordinacion_origen": origen, "estatus": "Baja", "fecha_baja": baja}
                    if origen != "CGOFP":
                        datos["direccion"] = None
                registros.append(reg)
    wb.close()
    return registros, omitidas


# ---------------------------------------------------------------- aplicación

def _deduplicar(registros: list[Registro], omitidas: list[dict[str, Any]]) -> list[Registro]:
    """Un número de empleado aparece una sola vez: activos > comisionados > bajas."""
    prioridad = {HOJA_ACTIVOS: 0, HOJA_COMISIONADOS: 1, HOJA_BAJAS: 2}
    elegido: dict[str, Registro] = {}
    for r in sorted(registros, key=lambda r: prioridad[r.hoja]):
        num = r.datos["num_empleado"]
        if num in elegido:
            omitidas.append({"hoja": r.hoja, "fila": r.fila, "motivo": f"Número de empleado repetido (se conserva el de «{elegido[num].hoja}»)"})
            continue
        elegido[num] = r
    return list(elegido.values())


def importar(db: Session, ruta: Path, usuario: str, confirmar: bool) -> dict[str, Any]:
    registros, omitidas = leer_libro(ruta)
    registros = _deduplicar(registros, omitidas)
    existentes = {c.num_empleado: c for c in db.scalars(select(Colaborador))}

    nuevos = actualizados = sin_cambios = 0
    comisiones_nuevas = 0
    for reg in registros:
        d = reg.datos
        d["avisos"] = reg.avisos
        d["pendiente_validacion"] = bool(reg.avisos) or (d["estatus"] == "Activo" and not (d["curp"] and d["rfc"]))
        col = existentes.get(d["num_empleado"])
        if col is None:
            col = Colaborador(**d)
            db.add(col)
            nuevos += 1
        else:
            cambios = {k: v for k, v in d.items() if getattr(col, k) != v}
            if cambios:
                for k, v in cambios.items():
                    setattr(col, k, v)
                actualizados += 1
            else:
                sin_cambios += 1
        if reg.comision:
            ya = any(c.tipo == reg.comision["tipo"] and c.estado == "vigente"
                     and c.coordinacion_destino == reg.comision["coordinacion_destino"]
                     and c.coordinacion_origen == reg.comision["coordinacion_origen"] for c in col.comisiones)
            if not ya:
                col.comisiones.append(Comision(**reg.comision, estado="vigente"))
                comisiones_nuevas += 1

    resumen: dict[str, Any] = {
        "archivo": ruta.name,
        "por_hoja": dict(Counter(r.hoja for r in registros)),
        "por_estatus": dict(Counter(r.datos["estatus"] for r in registros)),
        "nuevos": nuevos,
        "actualizados": actualizados,
        "sin_cambios": sin_cambios,
        "comisiones_nuevas": comisiones_nuevas,
        "pendientes_validacion": sum(r.datos["pendiente_validacion"] for r in registros),
        "avisos": dict(Counter(re.sub(r":.*", "", a) for r in registros for a in r.avisos)),
        "omitidas": omitidas,
    }
    if confirmar:
        db.add(Importacion(archivo=ruta.name, realizada_por=usuario, resumen=_serializable(resumen)))
        db.commit()
    else:
        db.rollback()
    return resumen


def _serializable(obj: Any) -> Any:
    if isinstance(obj, dict):
        return {k: _serializable(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_serializable(v) for v in obj]
    if isinstance(obj, date):
        return obj.isoformat()
    return obj
