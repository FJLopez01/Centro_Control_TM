import { useMutation, useQueryClient } from "@tanstack/react-query";
import { House, LogOut } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { CLAVE_YO, cerrarSesion, useYo } from "../api/auth";
import { cx } from "../lib/cx";
import { MODULOS } from "../modulos/registro";
import { Logotipo } from "./Logotipo";

function iniciales(nombre: string) {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

const claseEnlace = ({ isActive }: { isActive: boolean }) =>
  cx(
    "flex h-10 items-center gap-3 rounded-md px-3 text-sm font-medium no-underline transition-colors",
    isActive
      ? "bg-white/10 text-white shadow-[inset_3px_0_0_#C9A44C]"
      : "text-white/80 hover:bg-white/5 hover:text-white",
  );

export default function AppShell() {
  const { data: yo } = useYo();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const salir = useMutation({
    mutationFn: cerrarSesion,
    onSettled: () => {
      queryClient.setQueryData(CLAVE_YO, null);
      navigate("/login", { replace: true });
    },
  });

  if (!yo) return null;
  const modulos = MODULOS.filter((m) => yo.modulos.includes(m.id));

  return (
    <div className="flex min-h-screen flex-col bg-gris-100 font-sans text-gris-900">
      <header className="flex h-16 shrink-0 items-center gap-4 border-b border-gris-150 bg-white px-5">
        <div className="flex min-w-[228px] items-center gap-3">
          <Logotipo tamano={36} />
          <div className="flex flex-col leading-[1.15]">
            <span className="text-[13px] font-bold tracking-[.12em] text-verde-600">TREN MAYA</span>
            <span className="text-[11px] font-semibold text-gris-700">Sistema de Control de CGOFP</span>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-verde-600 text-[13px] font-semibold text-white" aria-hidden="true">
            {iniciales(yo.nombre)}
          </span>
          <span className="flex flex-col leading-tight max-[760px]:hidden">
            <span className="text-[13px] font-semibold">{yo.nombre}</span>
            <span className="text-[11px] text-gris-600">{yo.rol_nombre}</span>
          </span>
          <span className="mx-2 h-7 w-px bg-gris-150" aria-hidden="true" />
          <button
            type="button"
            onClick={() => salir.mutate()}
            disabled={salir.isPending}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border-0 bg-transparent px-3 text-sm font-semibold text-gris-700 hover:bg-gris-100 hover:text-verde-600 focus-visible:shadow-foco focus-visible:outline-none"
          >
            <LogOut size={18} strokeWidth={1.75} aria-hidden="true" />
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="flex flex-1">
        <aside aria-label="Navegación principal" className="flex w-[248px] shrink-0 flex-col gap-5 bg-verde-900 px-3 py-5 text-white">
          <nav className="flex flex-col gap-0.5">
            <span className="px-3 pb-1.5 text-[11px] font-semibold tracking-[.12em] text-dorado-300">GENERAL</span>
            <NavLink to="/" end className={claseEnlace}>
              <House size={18} strokeWidth={1.75} aria-hidden="true" />
              Inicio
            </NavLink>
          </nav>
          {modulos.length > 0 && (
            <nav className="flex flex-col gap-0.5">
              <span className="px-3 pb-1.5 text-[11px] font-semibold tracking-[.12em] text-dorado-300">MÓDULOS</span>
              {modulos.map(({ id, nombre, ruta, icono: Icono }) => (
                <NavLink key={id} to={ruta} className={claseEnlace}>
                  <Icono size={18} strokeWidth={1.75} aria-hidden="true" />
                  {nombre}
                </NavLink>
              ))}
            </nav>
          )}
        </aside>

        <main className="min-w-0 flex-1 px-8 pt-6 pb-10">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
