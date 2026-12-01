import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useYo } from "../api/auth";
import { MODULOS } from "../modulos/registro";

export default function Inicio() {
  const { data: yo } = useYo();
  if (!yo) return null;
  const modulos = MODULOS.filter((m) => yo.modulos.includes(m.id));

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-9 font-bold">Inicio</h1>
        <p className="m-0 text-sm leading-5 text-gris-700">Hola, {yo.nombre}. Elige un módulo para comenzar.</p>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-4">
        {modulos.map(({ id, nombre, descripcion, ruta, icono: Icono }) => (
          <Link
            key={id}
            to={ruta}
            className="group flex items-start gap-4 rounded-lg border border-gris-150 bg-white p-5 text-gris-900 no-underline shadow-sm transition-shadow hover:shadow-md focus-visible:shadow-foco focus-visible:outline-none"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-verde-100 bg-verde-50 text-verde-600">
              <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span className="flex flex-1 flex-col gap-1">
              <span className="text-base leading-6 font-semibold">{nombre}</span>
              <span className="text-[13px] leading-5 text-gris-700">{descripcion}</span>
            </span>
            <ChevronRight size={18} className="mt-0.5 text-gris-500 group-hover:text-verde-600" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </>
  );
}
