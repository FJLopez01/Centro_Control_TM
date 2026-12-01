from sqlalchemy import func, select

from scc.core.models import EventoAcceso, Sesion
from tests.conftest import CONTRASENA


def _iniciar(client, correo="ana@prueba.local", contrasena=CONTRASENA, recordar=False):
    return client.post("/api/auth/iniciar", json={"correo": correo, "contrasena": contrasena, "recordar": recordar})


def test_inicio_correcto_entrega_usuario_y_cookie(client, crear_usuario):
    crear_usuario()
    r = _iniciar(client, correo="  ANA@prueba.local ")
    assert r.status_code == 200
    datos = r.json()
    assert datos["correo"] == "ana@prueba.local"
    assert datos["rol"] == "operadora"
    assert datos["modulos"] == ["colaboradores", "vacaciones"]  # incidencias está apagado
    assert "administracion" not in datos["permisos"]
    cookie = r.headers["set-cookie"]
    assert "HttpOnly" in cookie and "SameSite=strict" in cookie
    assert "Max-Age" not in cookie  # sin "recordar", la cookie dura lo que la ventana

    yo = client.get("/api/auth/yo")
    assert yo.status_code == 200 and yo.json()["id"] == datos["id"]


def test_recordar_sesion_fija_duracion_de_cookie(client, crear_usuario):
    crear_usuario()
    r = _iniciar(client, recordar=True)
    assert "Max-Age=604800" in r.headers["set-cookie"]


def test_contrasena_incorrecta_mensaje_generico(client, crear_usuario):
    crear_usuario()
    r = _iniciar(client, contrasena="otra-cosa")
    assert r.status_code == 401
    assert r.json()["detail"]["codigo"] == "credenciales"

    r2 = _iniciar(client, correo="nadie@prueba.local")
    assert r2.status_code == 401
    assert r2.json()["detail"] == r.json()["detail"]  # no revela si el correo existe


def test_usuario_inactivo_no_entra(client, crear_usuario):
    crear_usuario(activo=False)
    assert _iniciar(client).status_code == 401


def test_bloqueo_tras_intentos_fallidos(client, crear_usuario):
    crear_usuario()
    for _ in range(4):
        assert _iniciar(client, contrasena="mal").status_code == 401
    r = _iniciar(client, contrasena="mal")
    assert r.status_code == 423
    assert r.json()["detail"]["minutos"] == 15
    # Ni la contraseña correcta entra mientras dure el bloqueo
    assert _iniciar(client).status_code == 423


def test_cerrar_sesion_revoca(client, crear_usuario, fabrica):
    crear_usuario()
    _iniciar(client)
    assert client.post("/api/auth/cerrar").status_code == 204
    assert client.get("/api/auth/yo").status_code == 401
    with fabrica() as db:
        assert db.scalar(select(func.count()).select_from(Sesion).where(Sesion.revocada_en.is_(None))) == 0


def test_sin_cookie_no_hay_acceso(client):
    r = client.get("/api/auth/yo")
    assert r.status_code == 401
    assert r.json()["detail"]["codigo"] == "sin_sesion"


def test_recuperar_responde_igual_y_registra_solo_si_existe(client, crear_usuario, fabrica):
    crear_usuario()
    a = client.post("/api/auth/recuperar", json={"correo": "ana@prueba.local"})
    b = client.post("/api/auth/recuperar", json={"correo": "nadie@prueba.local"})
    assert a.status_code == b.status_code == 202
    assert a.json() == b.json()
    with fabrica() as db:
        tipos = db.scalars(select(EventoAcceso.tipo)).all()
    assert tipos == ["solicitud_restablecimiento"]


def test_administrador_ve_modulo_administracion(client, crear_usuario):
    crear_usuario(correo="admin@prueba.local", rol="administrador")
    datos = _iniciar(client, correo="admin@prueba.local").json()
    assert datos["permisos"]["administracion"] == ["autorizar", "capturar", "exportar", "ver"]


def test_estado_del_sistema(client):
    r = client.get("/api/sistema/estado")
    assert r.status_code == 200
    datos = r.json()
    assert datos["version"] == "0.1.0"
    assert datos["actualizada"] is True
    assert isinstance(datos["conexion_cifrada"], bool)
