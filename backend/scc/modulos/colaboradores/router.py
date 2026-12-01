from datetime import date

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from ...core.deps import requiere_permiso
from ...db import get_db
from .models import Colaborador, Coordinacion, Denominacion, Direccion, Sede
from .schemas import Catalogos, FichaColaborador, ItemCatalogo
from .servicios import ficha

router = APIRouter(prefix="/api/colaboradores", tags=["colaboradores"])
puede_ver = requiere_permiso("colaboradores", "ver")


@router.get("/catalogos", response_model=Catalogos, dependencies=[Depends(puede_ver)])
def catalogos(db: Session = Depends(get_db)) -> Catalogos:
    return Catalogos(
        sedes=[ItemCatalogo(clave=s.clave, nombre=s.nombre) for s in db.scalars(select(Sede).order_by(Sede.orden))],
        direcciones=[
            ItemCatalogo(clave=d.clave, nombre=d.nombre, nombre_corto=d.nombre_corto)
            for d in db.scalars(select(Direccion).order_by(Direccion.orden))
        ],
        denominaciones=[
            ItemCatalogo(clave=d.clave, nombre=d.nombre, color=d.color)
            for d in db.scalars(select(Denominacion).order_by(Denominacion.orden))
        ],
        coordinaciones=[ItemCatalogo(clave=c.clave, nombre=c.nombre) for c in db.scalars(select(Coordinacion))],
    )


@router.get("", response_model=list[FichaColaborador], dependencies=[Depends(puede_ver)])
def directorio(db: Session = Depends(get_db)) -> list[FichaColaborador]:
    """Todo el directorio (unos cientos de registros): la búsqueda y los filtros se hacen en la app."""
    direcciones = {d.clave: d.nombre for d in db.scalars(select(Direccion))}
    hoy = date.today()
    cols = db.scalars(select(Colaborador).order_by(Colaborador.apellido_paterno, Colaborador.apellido_materno, Colaborador.nombres))
    return [ficha(c, direcciones, hoy) for c in cols]
