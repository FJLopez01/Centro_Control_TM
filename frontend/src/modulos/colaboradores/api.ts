import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/cliente";

export type Vinculo = "propio" | "extcom" | "env" | "ext";

export type FichaColaborador = {
  id: number;
  num_empleado: string;
  nombres: string;
  apellido_paterno: string;
  apellido_materno: string | null;
  denominacion: string | null;
  sede: string | null;
  genero: "M" | "F" | null;
  tipo_personal: "Militar" | "Civil" | null;
  tipo_contrato: string | null;
  puesto: string | null;
  direccion: string | null;
  direccion_texto: string;
  coordinacion_origen: string;
  estatus: "Activo" | "Baja" | "Comisionado";
  vinculo: Vinculo;
  bajo_responsabilidad: boolean;
  comision: {
    tipo: "recibida" | "enviada";
    coordinacion_origen: string;
    coordinacion_destino: string;
    fecha_inicio: string | null;
    fecha_fin: string | null;
  } | null;
  pendiente_validacion: boolean;
};

export type ItemCatalogo = { clave: string; nombre: string | null; nombre_corto?: string | null; color?: string | null };
export type Catalogos = {
  sedes: ItemCatalogo[];
  direcciones: ItemCatalogo[];
  denominaciones: ItemCatalogo[];
  coordinaciones: ItemCatalogo[];
};

export function useDirectorio() {
  return useQuery({ queryKey: ["colaboradores", "directorio"], queryFn: () => api<FichaColaborador[]>("/colaboradores") });
}

export function useCatalogos() {
  return useQuery({
    queryKey: ["colaboradores", "catalogos"],
    queryFn: () => api<Catalogos>("/colaboradores/catalogos"),
    staleTime: 30 * 60_000,
  });
}
