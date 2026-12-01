from pydantic import BaseModel, Field


class Credenciales(BaseModel):
    correo: str = Field(min_length=3, max_length=254)
    contrasena: str = Field(min_length=1, max_length=256)
    recordar: bool = False


class SolicitudRecuperacion(BaseModel):
    correo: str = Field(min_length=3, max_length=254)


class UsuarioActual(BaseModel):
    id: int
    correo: str
    nombre: str
    rol: str
    rol_nombre: str
    permisos: dict[str, list[str]]
    modulos: list[str]


class EstadoSistema(BaseModel):
    version: str
    version_minima: str
    actualizada: bool
    conexion_cifrada: bool
