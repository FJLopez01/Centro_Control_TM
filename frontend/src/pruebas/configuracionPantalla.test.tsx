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

describe("Vacaciones · Configuración", () => {
  it("desactiva, agrega con validación y elimina fechas del catálogo", async () => {
    montarEn("/vacaciones/configuracion");
    const u = userEvent.setup();
    const sw = await screen.findByRole("switch", {
      name: "Desactivar Día del Trabajo",
    });
    await u.click(sw);
    expect(
      await screen.findByRole("switch", { name: "Activar Día del Trabajo" }),
    ).toHaveAttribute("aria-checked", "false");

    await u.click(screen.getByRole("button", { name: "Agregar fecha" }));
    await u.click(screen.getByRole("button", { name: "Guardar fecha" }));
    expect(screen.getByText("Elige una fecha.")).toBeInTheDocument();
    await u.type(
      screen.getByLabelText(/^Fecha\*$/),
      `${new Date().getFullYear()}-06-01`,
    );
    await u.type(screen.getByLabelText(/^Nombre\*$/), "Aniversario del Tren Maya");
    await u.click(screen.getByRole("button", { name: "Guardar fecha" }));
    expect(
      await screen.findByText("Aniversario del Tren Maya"),
    ).toBeInTheDocument();

    await u.click(screen.getByRole("button", { name: "Eliminar Navidad" }));
    const dialogo = screen.getByRole("alertdialog");
    expect(
      within(dialogo).getByText(/Art\. 74 de la Ley Federal del Trabajo/),
    ).toBeInTheDocument();
    await u.click(within(dialogo).getByRole("button", { name: "Eliminar" }));
    expect(
      await screen.findByText("Navidad eliminado del catálogo"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /Navidad/ }),
    ).not.toBeInTheDocument();
  });
});
