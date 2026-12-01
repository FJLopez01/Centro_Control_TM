import { Construction } from "lucide-react";
import type { Modulo } from "./registro";

export default function ModuloEnConstruccion({ modulo }: { modulo: Modulo }) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-9 font-bold">{modulo.nombre}</h1>
        <p className="m-0 text-sm leading-5 text-gris-700">{modulo.descripcion}</p>
      </div>
      <div className="flex items-center gap-4 rounded-lg border border-gris-150 bg-white p-6 shadow-sm">
        <span className="flex h-10 w-10 items-center justify-center rounded-md bg-dorado-50 text-dorado-700">
          <Construction size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <p className="m-0 text-sm leading-[22px] text-gris-700">Este módulo está en construcción.</p>
      </div>
    </>
  );
}
