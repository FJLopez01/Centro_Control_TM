import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { montarEn } from "./montar";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem(
    "cgofp.sesion",
    JSON.stringify({
      id: "u-0001",
      nombre: "Elena Ruiz",
      nombreCorto: "Elena",
      iniciales: "ER",
      area: "Coordinación Operativa",
    }),
  );
});

describe("Incidencias · Bitácora", () => {
  it("filtra por tipo y búsqueda, y abre el visor del PDF", async () => {
    montarEn("/incidencias/bitacora");
    const u = userEvent.setup();
    const total = await screen.findByText(/registros en la bitácora$/);
    const n = Number(total.textContent!.split(" ")[0]);

    await u.click(screen.getByRole("button", { name: /Licencias médicas/ }));
    const filas = () =>
      within(
        screen.getByRole("region", { name: "Bitácora de incidencias" }),
      ).getAllByRole("button", { name: /^Abrir / });
    expect(
      filas().every((b) =>
        /^Abrir Licencia médica/.test(b.getAttribute("aria-label")!),
      ),
    ).toBe(true);
    expect(
      screen.getByText(/registros? con estos criterios$/),
    ).toBeInTheDocument();

    await u.type(
      screen.getByRole("searchbox", { name: "Buscar en la bitácora" }),
      "zzzz",
    );
    expect(screen.getByText("Sin coincidencias")).toBeInTheDocument();
    await u.click(
      screen.getAllByRole("button", { name: "Limpiar filtros" })[0]!,
    );
    expect(
      screen.getByText(`${n} registros en la bitácora`),
    ).toBeInTheDocument();

    const fila = screen.getAllByRole("button", {
      name: /^Abrir Licencia médica LM-/,
    })[0]!;
    const folio = /LM-\S+/.exec(fila.getAttribute("aria-label")!)![0];
    await u.click(fila);
    const visor = screen.getByRole("dialog", { name: `Documento ${folio}` });
    expect(within(visor).getAllByText(folio).length).toBeGreaterThan(0);
    await u.click(within(visor).getByRole("tab", { name: /Historial/ }));
    expect(
      within(visor).getByRole("button", { current: true }),
    ).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("avisa cuando el rango personalizado está invertido", async () => {
    montarEn("/incidencias/bitacora");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /Fechas/ }));
    await u.click(screen.getByRole("option", { name: /Rango personalizado/ }));
    await u.type(screen.getByLabelText("Desde"), "2026-10-10");
    await u.type(screen.getByLabelText("Hasta"), "2026-09-01");
    expect(
      screen.getByText("La fecha final es anterior a la inicial."),
    ).toBeInTheDocument();
  });
});
