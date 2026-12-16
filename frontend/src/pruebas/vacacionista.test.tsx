import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { montarEn } from "./montar";

beforeEach(() => {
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

describe("Vacaciones · Vacacionista", () => {
  it("filtra por estado, ordena y abre el saldo del colaborador desde la URL", async () => {
    const { enrutador } = montarEn("/vacaciones/vacacionista");
    const u = userEvent.setup();
    const tabla = await screen.findByRole("region", {
      name: /colaboradores?$/,
    });
    const total = within(tabla).getAllByRole("button", {
      name: /Semestre 2: /,
    }).length;
    expect(total).toBeGreaterThan(0);

    const estados = screen.getByRole("group", { name: "Filtrar por estado" });
    await u.click(within(estados).getByRole("button", { name: /^Sin saldo/ }));
    expect(enrutador.state.location.search).toBe("?est=sin");
    for (const fila of screen.getAllByRole("button", { name: /Semestre 2: / }))
      expect(fila).toHaveAccessibleName(/(Sin saldo|Sin derecho aún)$/);

    await u.click(screen.getByRole("button", { name: /Ocupados/ }));
    expect(enrutador.state.location.search).toBe("?est=sin&orden=ocu&desc=1");

    const [fila] = screen.getAllByRole("button", { name: /Semestre 2: / });
    await u.click(fila!);
    expect(enrutador.state.location.search).toMatch(/&colaborador=c\d+$/);
    const panel = screen.getByRole("dialog", { name: "Saldo de vacaciones" });
    expect(within(panel).getByText(/usados$/)).toBeInTheDocument();
    expect(
      within(panel).getByRole("link", { name: "Ver en el calendario" }),
    ).toHaveAttribute(
      "href",
      expect.stringMatching(/^\/vacaciones\/calendario/),
    );
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(enrutador.state.location.search).toBe("?est=sin&orden=ocu&desc=1");
  });

  it("la búsqueda sin coincidencias muestra el estado vacío y se puede limpiar", async () => {
    montarEn("/vacaciones/vacacionista?q=zzzz");
    const u = userEvent.setup();
    expect(
      await screen.findByText("Nadie coincide con la búsqueda"),
    ).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(
      screen.getAllByRole("button", { name: /Semestre 2: / }).length,
    ).toBeGreaterThan(0);
  });
});
