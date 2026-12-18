import { screen } from "@testing-library/react";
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
  URL.createObjectURL = () => "blob:prueba";
});

describe("Vacaciones · Documentos", () => {
  it("genera la remisión y el formato de una solicitud", async () => {
    montarEn("/vacaciones/documentos");
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: /^1 · / }));
    await u.click(
      screen.getByRole("button", { name: "Generar documento .docx" }),
    );
    expect(
      await screen.findByText(
        /^Remision_Periodos_Vacacionales_\d{4}_Dir1\.docx$/,
        { selector: ".dc-ok b" },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();

    await u.click(screen.getByRole("tab", { name: /Solicitud de Cambio/ }));
    expect(
      screen.getByText(
        "Elige una solicitud a la izquierda para llenar el formato.",
      ),
    ).toBeInTheDocument();
    await u.click(screen.getAllByRole("option")[0]!);
    expect(screen.getByText("Periodo solicitado")).toBeInTheDocument();
    await u.click(
      screen.getByRole("button", { name: "Generar documento .docx" }),
    );
    expect(
      await screen.findByText(
        /^Solicitud_Cambio_Vacaciones_.+\.docx$/,
        { selector: ".dc-ok b" },
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Generados en esta sesión")).toBeInTheDocument();
  });
});
