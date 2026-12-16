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

describe("Vacaciones · Carga masiva", () => {
  it("valida el archivo de ejemplo, filtra problemas e importa tras confirmar", async () => {
    montarEn("/vacaciones/carga-masiva");
    const u = userEvent.setup();
    await u.click(
      await screen.findByRole("button", {
        name: "Probar con un archivo de ejemplo",
      }),
    );
    expect(await screen.findByText("Registros detectados")).toBeInTheDocument();
    expect(screen.getByText(/datos de prueba/)).toBeInTheDocument();
    await u.click(screen.getByRole("button", { name: "Solo con problemas" }));
    expect(screen.queryAllByText("Válido")).toHaveLength(0);

    const importar = screen.getByRole("button", {
      name: /^Importar \d+ periodos/,
    });
    const n = importar.textContent!.match(/\d+/)![0];
    await u.click(importar);
    await u.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Confirmar importación",
      }),
    );
    expect(await screen.findByText("periodos importados")).toHaveTextContent(
      `${n} periodos importados`,
    );
    expect(
      screen.getByRole("link", { name: "Ver en el calendario" }),
    ).toHaveAttribute(
      "href",
      expect.stringMatching(/vista=anio&fecha=\d{4}-01-01$/),
    );
  });

  it("rechaza formatos que no son .xlsx ni .csv", async () => {
    montarEn("/vacaciones/carga-masiva");
    const u = userEvent.setup({ applyAccept: false });
    await u.upload(
      await screen.findByLabelText("Elegir archivo de vacaciones"),
      new File(["x"], "vacaciones.pdf", { type: "application/pdf" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Formato no admitido (.pdf). Usa .xlsx o .csv.",
    );
  });
});
