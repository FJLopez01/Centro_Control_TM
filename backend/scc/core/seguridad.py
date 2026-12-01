import hashlib
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_hasher = PasswordHasher()  # Argon2id con los parámetros recomendados por argon2-cffi
_HASH_FICTICIO = _hasher.hash("contrasena-ficticia-para-tiempo-constante")

LONGITUD_MINIMA = 10


def hashear(contrasena: str) -> str:
    return _hasher.hash(contrasena)


def verificar(hash_guardado: str, contrasena: str) -> bool:
    try:
        return _hasher.verify(hash_guardado, contrasena)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def verificar_ficticio(contrasena: str) -> None:
    """Gasta el mismo tiempo que una verificación real, para no revelar si el correo existe."""
    verificar(_HASH_FICTICIO, contrasena)


def necesita_rehash(hash_guardado: str) -> bool:
    return _hasher.check_needs_rehash(hash_guardado)


def nuevo_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
