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

describe("Incidencias · Avisos de cruce", () => {
  it("filtra por estado, despliega el mensaje y abre el PDF de la licencia", async () => {
    const { enrutador } = montarEn("/incidencias/avisos");
    const u = userEvent.setup();
    const tarjetas = await screen.findAllByRole("article");
    expect(tarjetas.length).toBeGreaterThan(0);

    await u.click(
      screen.getByRole("button", { name: /Reprogramación solicitada/ }),
    );
    expect(enrutador.state.location.search).toContain("estado=rep");
    await u.click(screen.getByRole("button", { name: /Todos/ }));

    const t = screen.getAllByRole("article")[0]!;
    await u.click(
      within(t).getByRole("button", { name: "Ver mensaje del aviso" }),
    );
    expect(
      within(t).getByText(/no se descuentan de tu saldo/),
    ).toBeInTheDocument();
    expect(enrutador.state.location.search).toMatch(/aviso=/);

    await u.click(
      within(t).getByRole("button", { name: "Ver PDF de la licencia" }),
    );
    expect(
      screen.getByRole("dialog", { name: /^Documento LM-/ }),
    ).toBeInTheDocument();
  });
});
