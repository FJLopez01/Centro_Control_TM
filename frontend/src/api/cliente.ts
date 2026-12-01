export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly datos: Record<string, unknown> | undefined;

  constructor(status: number, codigo: string, mensaje: string, datos?: Record<string, unknown>) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.datos = datos;
  }
}

type Opciones = { metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; cuerpo?: unknown };

export async function api<T>(ruta: string, { metodo = "GET", cuerpo }: Opciones = {}): Promise<T> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      credentials: "same-origin",
      headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    throw new ApiError(0, "sin_conexion", "No se pudo conectar con el sistema. Cierra y vuelve a abrir la aplicación.");
  }

  if (respuesta.status === 204) return undefined as T;
  const datos = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detalle = datos?.detail;
    const esObjeto = detalle && typeof detalle === "object" && !Array.isArray(detalle);
    if (!esObjeto && respuesta.status >= 500) {
      throw new ApiError(respuesta.status, "servidor", "El servidor del sistema no responde. Cierra y vuelve a abrir la aplicación.");
    }
    throw new ApiError(
      respuesta.status,
      esObjeto ? (detalle.codigo ?? "error") : "error",
      esObjeto ? (detalle.mensaje ?? "Ocurrió un error inesperado.") : "Ocurrió un error inesperado.",
      esObjeto ? detalle : undefined,
    );
  }
  return datos as T;
}
