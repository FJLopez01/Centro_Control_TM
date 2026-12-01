from datetime import date

from .models import Colaborador, Comision
from .schemas import ComisionResumen, FichaColaborador, Vinculo


def comision_activa(col: Colaborador, hoy: date) -> Comision | None:
    """Comisión en curso: vigente y ya iniciada. Una comisión vencida sigue contando hasta que se concluya."""
    activas = [c for c in col.comisiones if c.estado == "vigente" and (c.fecha_inicio is None or c.fecha_inicio <= hoy)]
    return max(activas, key=lambda c: (c.fecha_inicio or date.min, c.id), default=None)


def vinculo(col: Colaborador, com: Comision | None) -> tuple[Vinculo, bool]:
    """(vínculo con CGOFP, ¿está bajo su responsabilidad operativa?)."""
    if col.estatus != "Baja" and com is not None:
        return ("extcom", True) if com.tipo == "recibida" else ("env", False)
    if col.coordinacion_origen == "CGOFP":
        return ("ext", False) if col.estatus == "Baja" else ("propio", True)
    return "ext", False


def ficha(col: Colaborador, direcciones: dict[str, str], hoy: date) -> FichaColaborador:
    com = comision_activa(col, hoy) if col.estatus != "Baja" else None
    vin, resp = vinculo(col, com)
    if col.coordinacion_origen != "CGOFP":
        dir_txt = f"Área de origen por registrar · {col.coordinacion_origen}"
    else:
        dir_txt = direcciones.get(col.direccion or "", "Sin dirección asignada")
    estatus = "Baja" if col.estatus == "Baja" else ("Comisionado" if com else "Activo")
    return FichaColaborador(
        id=col.id,
        num_empleado=col.num_empleado,
        nombres=col.nombres,
        apellido_paterno=col.apellido_paterno,
        apellido_materno=col.apellido_materno,
        denominacion=col.denominacion,
        sede=col.sede,
        genero=col.genero,
        tipo_personal=col.tipo_personal,
        tipo_contrato=col.tipo_contrato,
        puesto=col.puesto,
        direccion=col.direccion,
        direccion_texto=dir_txt,
        coordinacion_origen=col.coordinacion_origen,
        estatus=estatus,
        vinculo=vin,
        bajo_responsabilidad=resp,
        comision=ComisionResumen.model_validate(com, from_attributes=True) if com else None,
        pendiente_validacion=col.pendiente_validacion,
    )
