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

describe("Incidencias · Expedientes", () => {
  it("busca a una persona, muestra su línea de tiempo y abre su PDF", async () => {
    const { enrutador } = montarEn("/incidencias/expedientes");
    const u = userEvent.setup();
    const lista = await screen.findByRole("navigation", {
      name: "Colaboradores",
    });
    const primero = within(lista).getAllByRole("button")[0]!;
    expect(primero).toHaveAttribute("aria-current", "true");

    await u.type(
      screen.getByRole("searchbox", { name: "Buscar colaborador" }),
      "zzzz",
    );
    expect(
      screen.getByText("Nadie coincide con la búsqueda."),
    ).toBeInTheDocument();
    await u.clear(
      screen.getByRole("searchbox", { name: "Buscar colaborador" }),
    );

    const otro = within(lista).getAllByRole("button")[1]!;
    const nombre = otro.querySelector("b")!.textContent!;
    await u.click(otro);
    expect(enrutador.state.location.search).toMatch(/^\?colaborador=/);
    const exp = screen.getByRole("region", { name: `Expediente de ${nombre}` });
    const pdfs = within(exp).getAllByRole("button", { name: /^Ver PDF / });
    await u.click(pdfs[0]!);
    const visor = screen.getByRole("dialog");
    expect(
      within(visor).getByText(
        new RegExp(`Registro 1 de ${pdfs.length} del expediente`),
      ),
    ).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
