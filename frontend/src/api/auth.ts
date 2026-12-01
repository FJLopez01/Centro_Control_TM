import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "./cliente";

export type UsuarioActual = {
  id: number;
  correo: string;
  nombre: string;
  rol: string;
  rol_nombre: string;
  permisos: Record<string, string[]>;
  modulos: string[];
};

export const CLAVE_YO = ["auth", "yo"] as const;

export function useYo() {
  return useQuery({
    queryKey: CLAVE_YO,
    queryFn: async (): Promise<UsuarioActual | null> => {
      try {
        return await api<UsuarioActual>("/auth/yo");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

export const iniciarSesion = (datos: { correo: string; contrasena: string; recordar: boolean }) =>
  api<UsuarioActual>("/auth/iniciar", { metodo: "POST", cuerpo: datos });

export const cerrarSesion = () => api<void>("/auth/cerrar", { metodo: "POST" });

export const solicitarRecuperacion = (correo: string) =>
  api<{ recibida: boolean }>("/auth/recuperar", { metodo: "POST", cuerpo: { correo } });
