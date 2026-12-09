import type { Credenciales, ResultadoAcceso, ServicioAcceso, Usuario } from '../contratos';
import { borrar, escribirJson, leerJson } from './almacen';
import { CUENTAS_LOCALES } from './semilla';

const CLAVE_SESION = 'cgofp.sesion';
const CLAVE_INTENTOS = 'cgofp.intentos';
export const MAX_INTENTOS = 5;
export const MINUTOS_BLOQUEO = 15;

interface RegistroIntentos {
  fallidos: number;
  bloqueadoHasta: number | null;
}

function normalizar(usuario: string): string {
  return usuario.trim().toLowerCase();
}

/** Acepta el correo completo o solo la parte antes de la arroba. */
function coincide(cuenta: string, escrito: string): boolean {
  const e = normalizar(escrito);
  return cuenta === e || cuenta.split('@')[0] === e;
}

export function crearAccesoLocal(ahora: () => number = Date.now): ServicioAcceso {
  return {
    async iniciarSesion({ usuario, contrasena, recordar }: Credenciales): Promise<ResultadoAcceso> {
      const clave = `${CLAVE_INTENTOS}:${normalizar(usuario)}`;
      const registro = leerJson<RegistroIntentos>('local', clave) ?? { fallidos: 0, bloqueadoHasta: null };

      if (registro.bloqueadoHasta && registro.bloqueadoHasta > ahora()) {
        return { ok: false, motivo: 'bloqueado', minutos: Math.ceil((registro.bloqueadoHasta - ahora()) / 60000) };
      }

      const cuenta = CUENTAS_LOCALES.find((c) => coincide(c.usuario, usuario) && c.contrasena === contrasena);
      if (!cuenta) {
        const fallidos = (registro.bloqueadoHasta ? 0 : registro.fallidos) + 1;
        if (fallidos >= MAX_INTENTOS) {
          escribirJson('local', clave, { fallidos: 0, bloqueadoHasta: ahora() + MINUTOS_BLOQUEO * 60000 });
          return { ok: false, motivo: 'bloqueado', minutos: MINUTOS_BLOQUEO };
        }
        escribirJson('local', clave, { fallidos, bloqueadoHasta: null });
        return { ok: false, motivo: 'credenciales', intentosRestantes: MAX_INTENTOS - fallidos };
      }

      borrar('local', clave);
      escribirJson(recordar ? 'local' : 'sesion', CLAVE_SESION, cuenta.perfil);
      return { ok: true, usuario: cuenta.perfil };
    },

    async cerrarSesion(): Promise<void> {
      borrar('sesion', CLAVE_SESION);
      borrar('local', CLAVE_SESION);
    },

    sesionActual(): Usuario | null {
      return leerJson<Usuario>('sesion', CLAVE_SESION) ?? leerJson<Usuario>('local', CLAVE_SESION);
    },
  };
}
