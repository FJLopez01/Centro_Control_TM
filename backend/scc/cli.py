"""Herramientas de administración: python -m scc.cli <comando>."""

import argparse
import sys
from getpass import getpass

from sqlalchemy import select

from .core import seguridad
from .core.models import Rol, Usuario
from .db import fabrica_sesiones


def _pedir_contrasena() -> str:
    contrasena = getpass("Contraseña nueva: ")
    if len(contrasena) < seguridad.LONGITUD_MINIMA:
        sys.exit(f"La contraseña debe tener al menos {seguridad.LONGITUD_MINIMA} caracteres.")
    if getpass("Confírmala: ") != contrasena:
        sys.exit("Las contraseñas no coinciden.")
    return contrasena


def crear_usuario(args: argparse.Namespace) -> None:
    correo = args.correo.strip().lower()
    with fabrica_sesiones()() as db:
        rol = db.scalar(select(Rol).where(Rol.clave == args.rol))
        if rol is None:
            sys.exit(f"No existe el rol «{args.rol}».")
        if db.scalar(select(Usuario).where(Usuario.correo == correo)):
            sys.exit(f"Ya existe un usuario con el correo {correo}.")
        contrasena = _pedir_contrasena()
        db.add(Usuario(correo=correo, nombre=args.nombre.strip(), hash_contrasena=seguridad.hashear(contrasena), rol_id=rol.id))
        db.commit()
    print(f"Usuario creado: {correo} ({args.rol}).")


def restablecer(args: argparse.Namespace) -> None:
    correo = args.correo.strip().lower()
    with fabrica_sesiones()() as db:
        usuario = db.scalar(select(Usuario).where(Usuario.correo == correo))
        if usuario is None:
            sys.exit(f"No existe el usuario {correo}.")
        usuario.hash_contrasena = seguridad.hashear(_pedir_contrasena())
        usuario.intentos_fallidos = 0
        usuario.bloqueado_hasta = None
        db.commit()
    print(f"Contraseña restablecida y cuenta desbloqueada: {correo}.")


def importar_padron(args: argparse.Namespace) -> None:
    from pathlib import Path

    from .modulos.colaboradores.importador import importar

    ruta = Path(args.archivo)
    if not ruta.is_file():
        sys.exit(f"No existe el archivo {ruta}.")
    with fabrica_sesiones()() as db:
        r = importar(db, ruta, usuario=args.usuario, confirmar=args.confirmar)

    print(("IMPORTACIÓN APLICADA" if args.confirmar else "SIMULACIÓN (no se guardó nada; usa --confirmar para aplicar)") + f" · {r['archivo']}")
    print(f"  Registros por hoja: {r['por_hoja']}")
    print(f"  Por estatus: {r['por_estatus']}")
    print(f"  Nuevos: {r['nuevos']} · Actualizados: {r['actualizados']} · Sin cambios: {r['sin_cambios']} · Comisiones nuevas: {r['comisiones_nuevas']}")
    print(f"  Pendientes de validación: {r['pendientes_validacion']}")
    if r["avisos"]:
        print("  Avisos:")
        for aviso, n in sorted(r["avisos"].items(), key=lambda x: -x[1]):
            print(f"    {n:>4} × {aviso}")
    if r["omitidas"]:
        print(f"  Filas omitidas: {len(r['omitidas'])}")
        for o in r["omitidas"]:
            print(f"    {o['hoja']} · fila {o['fila']}: {o['motivo']}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="scc", description="Administración del Sistema de Control de CGOFP")
    sub = parser.add_subparsers(required=True)

    p = sub.add_parser("crear-usuario", help="Crea un usuario (pide la contraseña sin mostrarla)")
    p.add_argument("--correo", required=True)
    p.add_argument("--nombre", required=True)
    p.add_argument("--rol", choices=["administrador", "operadora"], default="operadora")
    p.set_defaults(func=crear_usuario)

    p = sub.add_parser("restablecer", help="Cambia la contraseña de un usuario y lo desbloquea")
    p.add_argument("--correo", required=True)
    p.set_defaults(func=restablecer)

    p = sub.add_parser("importar-padron", help="Importa el padrón de RH (.xlsx). Sin --confirmar solo simula")
    p.add_argument("archivo")
    p.add_argument("--confirmar", action="store_true", help="Guarda los cambios en la base de datos")
    p.add_argument("--usuario", default="administrador", help="Quién realiza la importación (queda en el registro)")
    p.set_defaults(func=importar_padron)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
