from datetime import date
from typing import Literal

from pydantic import BaseModel

Vinculo = Literal["propio", "extcom", "env", "ext"]


class ItemCatalogo(BaseModel):
    clave: str
    nombre: str | None
    nombre_corto: str | None = None
    color: str | None = None


class Catalogos(BaseModel):
    sedes: list[ItemCatalogo]
    direcciones: list[ItemCatalogo]
    denominaciones: list[ItemCatalogo]
    coordinaciones: list[ItemCatalogo]


class ComisionResumen(BaseModel):
    tipo: Literal["recibida", "enviada"]
    coordinacion_origen: str
    coordinacion_destino: str
    fecha_inicio: date | None
    fecha_fin: date | None


class FichaColaborador(BaseModel):
    """Lo necesario para la ficha del Directorio. Sin datos personales sensibles."""

    id: int
    num_empleado: str
    nombres: str
    apellido_paterno: str
    apellido_materno: str | None
    denominacion: str | None
    sede: str | None
    genero: str | None
    tipo_personal: str | None
    tipo_contrato: str | None
    puesto: str | None
    direccion: str | None
    direccion_texto: str
    coordinacion_origen: str
    estatus: Literal["Activo", "Baja", "Comisionado"]
    vinculo: Vinculo
    bajo_responsabilidad: bool
    comision: ComisionResumen | None
    pendiente_validacion: bool
