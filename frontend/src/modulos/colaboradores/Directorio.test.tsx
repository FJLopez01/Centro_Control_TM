import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import type { FichaColaborador } from "./api";
import Directorio from "./Directorio";

// Datos INVENTADOS para la prueba.
function ficha(n: number, extra: Partial<FichaColaborador> = {}): FichaColaborador {
  return {
    id: n,
    num_empleado: String(900000 + n),
    nombres: `Nombre${n}`,
    apellido_paterno: "Prueba",
    apellido_materno: "Ficticio",
    denominacion: "MAQUINISTA",
    sede: "CAE",
    genero: "M",
    tipo_personal: "Militar",
    tipo_contrato: "Estructural",
    puesto: "Puesto de prueba",
    direccion: "dgrt",
    direccion_texto: "Dirección de prueba",
    coordinacion_origen: "CGOFP",
    estatus: "Activo",
    vinculo: "propio",
    bajo_responsabilidad: true,
    comision: null,
    pendiente_validacion: false,
    ...extra,
  };
}

const PROPIOS = Array.from({ length: 13 }, (_, i) => ficha(i + 1));
const RECIBIDO = ficha(20, {
  nombres: "Recibida",
  denominacion: "SAB",
  coordinacion_origen: "CGOFC",
  estatus: "Comisionado",
  vinculo: "extcom",
  comision: { tipo: "recibida", coordinacion_origen: "CGOFC", coordinacion_destino: "CGOFP", fecha_inicio: "2025-01-01", fecha_fin: null },
});
const ENVIADO = ficha(21, {
  nombres: "Enviado",
  estatus: "Comisionado",
  vinculo: "env",
  bajo_responsabilidad: false,
  comision: { tipo: "enviada", coordinacion_origen: "CGOFP", coordinacion_destino: "CGF", fecha_inicio: "2025-01-01", fecha_fin: null },
});
const BAJA = ficha(22, { nombres: "Baja", estatus: "Baja", vinculo: "ext", bajo_responsabilidad: false });

const YO = { id: 1, correo: "x@prueba.test", nombre: "Usuaria", rol: "operadora", rol_nombre: "Operadora", permisos: { colaboradores: ["capturar", "ver"] }, modulos: ["colaboradores"] };
const CATALOGOS = {
  sedes: [{ clave: "CAE", nombre: "Cancún (CAE)" }],
  direcciones: [{ clave: "dgrt", nombre: "Dirección", nombre_corto: "D. de Gestión de Recursos Técnicos" }],
  denominaciones: [{ clave: "MAQUINISTA", nombre: "Maquinista", color: "#DBF2D0" }, { clave: "SAB", nombre: "SAB", color: "#F2CEEF" }],
  coordinaciones: [],
};

function montar(datos: FichaColaborador[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const ruta = url.replace(/^\/api/, "");
      const body = ruta === "/colaboradores" ? datos : ruta === "/colaboradores/catalogos" ? CATALOGOS : ruta === "/auth/yo" ? YO : {};
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    }),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/colaboradores/directorio"]}>
        <Directorio />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

test("alcances: bajo responsabilidad cuenta propios + recibidos, no enviados ni bajas", async () => {
  montar([...PROPIOS, RECIBIDO, ENVIADO, BAJA]);
  expect(await screen.findByText("14 bajo responsabilidad de CGOFP")).toBeInTheDocument();
  const grupo = screen.getByRole("group", { name: "Alcance del directorio" });
  expect(within(grupo).getByRole("button", { name: "Bajo responsabilidad CGOFP · 14" })).toHaveAttribute("aria-pressed", "true");
  expect(within(grupo).getByRole("button", { name: "Enviados · historial · 1" })).toBeInTheDocument();
  expect(within(grupo).getByRole("button", { name: "Todos · 16" })).toBeInTheDocument();
  expect(screen.getByText("Mostrando 12 de 14 fichas · página 1 de 2")).toBeInTheDocument();
});

test("etiquetas de vínculo e INDEFINIDO como en el lienzo", async () => {
  montar([RECIBIDO, ENVIADO, BAJA]);
  expect(await screen.findByText("COMISIONADO RECIBIDO · DE CGOFC")).toBeInTheDocument();
  expect(screen.getByText("INDEFINIDO")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /^Todos/ }));
  expect(screen.getByText("COMISIONADO ENVIADO · A CGF")).toBeInTheDocument();
  expect(screen.getByText("BAJA · CGOFP")).toBeInTheDocument();
});

test("búsqueda sin acentos y paginación", async () => {
  montar([...PROPIOS, RECIBIDO]);
  await screen.findByText("Mostrando 12 de 14 fichas · página 1 de 2");
  await userEvent.click(screen.getByRole("button", { name: "2" }));
  expect(screen.getByText("Mostrando 2 de 14 fichas · página 2 de 2")).toBeInTheDocument();
  await userEvent.type(screen.getByRole("textbox", { name: "Buscar colaborador" }), "recibída");
  expect(screen.getByText("1 coincidencias de 14 · página 1 de 1")).toBeInTheDocument();
});

test("filtro de denominación y estado vacío", async () => {
  montar([...PROPIOS, RECIBIDO]);
  await screen.findByText("Mostrando 12 de 14 fichas · página 1 de 2");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Denominación" }), "SAB");
  expect(screen.getByText("1 coincidencias de 14 · página 1 de 1")).toBeInTheDocument();
  await userEvent.type(screen.getByRole("textbox", { name: "Buscar colaborador" }), "nadie");
  expect(screen.getByText("Sin colaboradores para la búsqueda o filtros")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda y filtros" }));
  expect(screen.getByText("Mostrando 12 de 14 fichas · página 1 de 2")).toBeInTheDocument();
});
