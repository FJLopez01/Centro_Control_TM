import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "../lib/cx";

type Tipo = "error" | "advertencia" | "info" | "exito";

const ESTILO: Record<Tipo, string> = {
  error: "border-error-borde bg-error-fondo text-error-texto",
  advertencia: "border-advertencia-borde bg-advertencia-fondo text-advertencia-texto",
  info: "border-info-borde bg-info-fondo text-info-texto",
  exito: "border-exito-borde bg-exito-fondo text-exito-texto",
};

const ICONO: Record<Tipo, typeof Info> = {
  error: CircleAlert,
  advertencia: TriangleAlert,
  info: Info,
  exito: CircleCheck,
};

export function Aviso({ tipo, titulo, children }: { tipo: Tipo; titulo?: string; children: ReactNode }) {
  const Icono = ICONO[tipo];
  return (
    <div
      role={tipo === "error" || tipo === "advertencia" ? "alert" : "status"}
      className={cx("flex animate-aparecer gap-3 rounded-md border px-3.5 py-3 text-[13px] leading-5", ESTILO[tipo])}
    >
      <Icono size={18} strokeWidth={1.75} className="mt-px shrink-0" aria-hidden="true" />
      <div>
        {titulo && <strong className="font-semibold">{titulo} </strong>}
        {children}
      </div>
    </div>
  );
}
