/** Acceso seguro a sessionStorage/localStorage (pueden no existir o estar bloqueados). */
type Tipo = 'sesion' | 'local';

function obtener(tipo: Tipo): Storage | null {
  try {
    return tipo === 'sesion' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

export function leerJson<T>(tipo: Tipo, clave: string): T | null {
  const crudo = obtener(tipo)?.getItem(clave);
  if (!crudo) return null;
  try {
    return JSON.parse(crudo) as T;
  } catch {
    return null;
  }
}

export function escribirJson(tipo: Tipo, clave: string, valor: unknown): void {
  try {
    obtener(tipo)?.setItem(clave, JSON.stringify(valor));
  } catch {
    /* almacenamiento lleno o bloqueado: la sesión vive solo en memoria */
  }
}

export function borrar(tipo: Tipo, clave: string): void {
  try {
    obtener(tipo)?.removeItem(clave);
  } catch {
    /* sin almacenamiento disponible */
  }
}
