import { useQuery } from "@tanstack/react-query";
import { api } from "./cliente";

export type EstadoSistema = {
  version: string;
  version_minima: string;
  actualizada: boolean;
  conexion_cifrada: boolean;
};

export function useEstadoSistema() {
  return useQuery({
    queryKey: ["sistema", "estado"],
    queryFn: () => api<EstadoSistema>("/sistema/estado"),
    staleTime: 5 * 60_000,
  });
}
