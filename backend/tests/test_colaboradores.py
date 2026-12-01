"""Pruebas del módulo Colaboradores. Todos los datos son INVENTADOS; solo imitan la estructura del padrón."""

from datetime import date, datetime

import openpyxl
import pytest
from sqlalchemy import func, select

from scc.modulos.colaboradores.importador import fecha, importar, separar_nombre
from scc.modulos.colaboradores.models import Colaborador, Comision, Importacion
from tests.conftest import CONTRASENA

ENC_ACTIVOS = ["Nº", "No.", "Nº DE EMPLEADO", "NOMBRE DEL COLABORADOR", "NOMBRE", "DENOMINACION", "SEDE", "GENERO", "TIPO",
               "FECHA DE NACIMIENTO", "CURP", "RFC", "Teléfono", "Correo", "FECHA DE INGRESO", "Escalon",
               "COORD. A LA QUE PERTENECEN", "TIPO DE CONTRATO", "PUESTO", "NIVEL DEL PUESTO", "ID-RUSP", "GRADO",
               "MATRICULA MILITAR", "ÁREA", "EXPEDIENTE"]
ENC_COM = ["No.", "Nº DE EMPLEADO", "NOMBRE DEL COLABORADOR", "NOMBRE", "DENOMINACION", "SEDE", "GENERO", "TIPO",
           "FECHA DE INGRESO", "COORD. A LA QUE PERTENECE", "COORD. EN LA QUE SE DESEMPEÑA", "TIPO DE CONTRATO", "PUESTO", "ÁREA"]
ENC_BAJAS = ["Nº", "Nº DE EMPLEADO", "NOMBRE DEL COLABORADOR", "FECHA DE BAJA", "SEDE", "PUESTO", "DENOMINACION", "ÁREA",
             None, "Nº DE EMPLEADO", "NOMBRE DEL COLABORADOR", "FECHA DE BAJA", "COORD. DE ORIGEN"]
DGRT = "DIREC. DE GESTIÓN DE RECURSOS TÉCNICOS FERROVIARIOS DE TRANSPORTE DE PASAJEROS"
CURP_OK = "PEPJ900101HYNRRN09"
RFC_OK = "PEPJ900101AB1"


def _fila(enc, **v):
    return [v.get(h) for h in enc]


@pytest.fixture
def padron(tmp_path):
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "BASE DE DATOS COLAB."
    ws.append(ENC_ACTIVOS)
    ws.append(_fila(ENC_ACTIVOS, **{"Nº DE EMPLEADO": 900001, "NOMBRE DEL COLABORADOR": "Juan José Pérez Pérez",
                                    "NOMBRE": "JUAN JOSE PEREZ PEREZ", "DENOMINACION": "MAQUINISTA", "SEDE": "CANCÚN",
                                    "GENERO": "M", "TIPO": "MILITAR", "FECHA DE NACIMIENTO": "01/01/1990", "CURP": CURP_OK,
                                    "RFC": RFC_OK, "Teléfono": 9990001111, "FECHA DE INGRESO": datetime(2024, 3, 1),
                                    "Escalon": "1ER. ELN. 2024", "COORD. A LA QUE PERTENECEN": "CGOFP",
                                    "TIPO DE CONTRATO": "Estructura", "PUESTO": "Puesto de prueba", "NIVEL DEL PUESTO": "P31",
                                    "GRADO": "Tte. Mqta.", "ÁREA": DGRT, "EXPEDIENTE": "Documentación"}))
    ws.append(_fila(ENC_ACTIVOS, **{"Nº DE EMPLEADO": 900002, "NOMBRE DEL COLABORADOR": "Ana de la Fuente", "NOMBRE": "ANA DE LA FUENTE",
                                    "DENOMINACION": "SAB", "SEDE": "MÉRIDA", "GENERO": "F", "TIPO": "CIVIL",
                                    "FECHA DE INGRESO": datetime(2025, 1, 15), "Escalon": "N/A",
                                    "COORD. A LA QUE PERTENECEN": "CGOFC", "TIPO DE CONTRATO": "Eventual", "ÁREA": DGRT}))
    ws.append(_fila(ENC_ACTIVOS, **{"Nº DE EMPLEADO": "abc", "NOMBRE DEL COLABORADOR": "Sin Número Válido"}))

    ws = wb.create_sheet("COMISIONADOS")
    ws.append(ENC_COM)
    ws.append(_fila(ENC_COM, **{"Nº DE EMPLEADO": 900003, "NOMBRE DEL COLABORADOR": "Luis Gómez Ruiz", "NOMBRE": "LUIS GOMEZ RUIZ",
                                "DENOMINACION": "COMISIONADO", "SEDE": "MÉRIDA", "GENERO": "M", "TIPO": "CIVIL",
                                "FECHA DE INGRESO": datetime(2025, 6, 1), "COORD. A LA QUE PERTENECE": "CGOFP",
                                "COORD. EN LA QUE SE DESEMPEÑA": "FINANZAS", "TIPO DE CONTRATO": "Eventual"}))

    ws = wb.create_sheet("BAJAS")
    ws.append(ENC_BAJAS)
    ws.append([1, 900004, "Marta Díaz Solís", datetime(2025, 8, 31), "CHETUMAL", "Puesto anterior", "CGOFP", DGRT,
               None, 900005, "Pedro Cruz Mena", datetime(2025, 9, 30), "CGGIF"])
    ws.append([2, 123, "Número Corto Inválido", None, None, None, None, None, None, None, None, None, None])
    ws.append([3, 900001, "Juan José Pérez Pérez", datetime(2023, 1, 1), None, None, None, None, None, None, None, None, None])

    ruta = tmp_path / "padron_ficticio.xlsx"
    wb.save(ruta)
    return ruta


# ---------------------------------------------------------------- funciones puras

def test_separar_nombre():
    assert separar_nombre("Juan José Pérez Pérez") == ("Juan José", "Pérez", "Pérez", [])
    nombres, pat, mat, avisos = separar_nombre("Ana de la Fuente")
    assert avisos and "compuesto" in avisos[0]
    assert separar_nombre("Solo")[3]


def test_fecha():
    assert fecha("31/12/1990") == date(1990, 12, 31)
    assert fecha(datetime(2024, 1, 2, 10, 0)) == date(2024, 1, 2)
    assert fecha("no es fecha") is None
    assert fecha("5 de Marzo de 1991") == date(1991, 3, 5)
    assert fecha("12 DE SEPTIEMBRE DEL 1988") == date(1988, 9, 12)
    assert fecha("N/A") is None and fecha("PENDIENTE") is None


# ---------------------------------------------------------------- importación

def test_simulacion_no_guarda(fabrica, padron):
    with fabrica() as db:
        r = importar(db, padron, usuario="prueba", confirmar=False)
    assert r["nuevos"] == 5
    with fabrica() as db:
        assert db.scalar(select(func.count()).select_from(Colaborador)) == 0
        assert db.scalar(select(func.count()).select_from(Importacion)) == 0


def test_importacion_completa(fabrica, padron):
    with fabrica() as db:
        r = importar(db, padron, usuario="prueba", confirmar=True)
    assert r["por_estatus"] == {"Activo": 3, "Baja": 2}
    assert r["comisiones_nuevas"] == 2
    motivos = sorted(o["motivo"] for o in r["omitidas"])
    assert len(motivos) == 3  # «abc», número corto y el 900001 repetido en BAJAS
    assert any("repetido" in m for m in motivos)

    with fabrica() as db:
        juan = db.scalar(select(Colaborador).where(Colaborador.num_empleado == "900001"))
        assert (juan.nombres, juan.apellido_paterno, juan.apellido_materno) == ("Juan José", "Pérez", "Pérez")
        assert (juan.sede, juan.direccion, juan.tipo_contrato, juan.tipo_personal) == ("CAE", "dgrt", "Estructural", "Militar")
        assert juan.fecha_nacimiento == date(1990, 1, 1) and juan.telefono == "9990001111"
        assert juan.expediente_completo and not juan.pendiente_validacion and juan.estatus == "Activo"

        ana = db.scalar(select(Colaborador).where(Colaborador.num_empleado == "900002"))
        assert ana.coordinacion_origen == "CGOFC" and ana.direccion is None and ana.escalon is None
        assert ana.pendiente_validacion  # apellido compuesto y sin CURP/RFC
        assert [(c.tipo, c.coordinacion_origen, c.coordinacion_destino) for c in ana.comisiones] == [("recibida", "CGOFC", "CGOFP")]

        luis = db.scalar(select(Colaborador).where(Colaborador.num_empleado == "900003"))
        assert luis.denominacion is None
        assert [(c.tipo, c.coordinacion_destino) for c in luis.comisiones] == [("enviada", "CGF")]

        pedro = db.scalar(select(Colaborador).where(Colaborador.num_empleado == "900005"))
        assert pedro.estatus == "Baja" and pedro.coordinacion_origen == "CGGIF" and pedro.fecha_baja == date(2025, 9, 30)


def test_reimportar_no_duplica(fabrica, padron):
    with fabrica() as db:
        importar(db, padron, usuario="prueba", confirmar=True)
    with fabrica() as db:
        r = importar(db, padron, usuario="prueba", confirmar=True)
    assert r["nuevos"] == 0 and r["actualizados"] == 0 and r["sin_cambios"] == 5 and r["comisiones_nuevas"] == 0
    with fabrica() as db:
        assert db.scalar(select(func.count()).select_from(Comision)) == 2


# ---------------------------------------------------------------- API

def _entrar(client, crear_usuario, rol="operadora"):
    crear_usuario(rol=rol)
    client.post("/api/auth/iniciar", json={"correo": "ana@prueba.local", "contrasena": CONTRASENA})


def test_directorio_requiere_sesion(client):
    assert client.get("/api/colaboradores").status_code == 401


def test_directorio_vinculos_y_sin_datos_sensibles(client, crear_usuario, fabrica, padron):
    with fabrica() as db:
        importar(db, padron, usuario="prueba", confirmar=True)
    _entrar(client, crear_usuario)
    r = client.get("/api/colaboradores")
    assert r.status_code == 200
    fichas = {f["num_empleado"]: f for f in r.json()}
    assert len(fichas) == 5

    assert (fichas["900001"]["vinculo"], fichas["900001"]["estatus"], fichas["900001"]["bajo_responsabilidad"]) == ("propio", "Activo", True)
    assert (fichas["900002"]["vinculo"], fichas["900002"]["estatus"], fichas["900002"]["bajo_responsabilidad"]) == ("extcom", "Comisionado", True)
    assert fichas["900002"]["direccion_texto"] == "Área de origen por registrar · CGOFC"
    assert (fichas["900003"]["vinculo"], fichas["900003"]["bajo_responsabilidad"]) == ("env", False)
    assert (fichas["900004"]["vinculo"], fichas["900004"]["estatus"]) == ("ext", "Baja")
    assert fichas["900001"]["direccion_texto"].startswith("Dirección de Gestión de Recursos Técnicos")

    for sensible in ("curp", "rfc", "telefono", "correo", "fecha_nacimiento", "matricula_militar"):
        assert sensible not in fichas["900001"]


def test_catalogos(client, crear_usuario):
    _entrar(client, crear_usuario)
    c = client.get("/api/colaboradores/catalogos").json()
    assert [s["clave"] for s in c["sedes"]] == ["CAE", "MET", "SFC", "PAL", "CHE"]
    assert [d["clave"] for d in c["direcciones"]] == ["coord", "dgo", "dgrt", "dppo"]
    assert {d["clave"]: d["color"] for d in c["denominaciones"]}["MAQUINISTA"] == "#DBF2D0"
