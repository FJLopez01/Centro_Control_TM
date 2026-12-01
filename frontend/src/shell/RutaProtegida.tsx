import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useYo } from "../api/auth";
import { Aviso } from "../ui/Aviso";

export function RutaProtegida({ children }: { children: ReactNode }) {
  const yo = useYo();
  if (yo.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gris-100 text-verde-600" role="status" aria-label="Cargando">
        <LoaderCircle size={28} className="animate-girar" aria-hidden="true" />
      </div>
    );
  }
  if (yo.isError) {
    return (
      <div className="mx-auto mt-24 max-w-md px-6">
        <Aviso tipo="error">{yo.error.message}</Aviso>
      </div>
    );
  }
  if (!yo.data) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function RequiereModulo({ modulo, children }: { modulo: string; children: ReactNode }) {
  const yo = useYo();
  if (!yo.data?.modulos.includes(modulo)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
