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

describe("Vacaciones · Solicitudes", () => {
  it("la Coordinación firma un cambio aprobado después de revisar sus alertas", async () => {
    const { enrutador } = montarEn("/vacaciones/solicitudes");
    const u = userEvent.setup();
    const etapas = await screen.findByRole("tablist", { name: "Etapas" });
    expect(
      within(etapas).getByRole("tab", { selected: true }),
    ).toHaveTextContent("Aprobadas");
    const [fila] = screen.getAllByRole("button", {
      name: /^SV-\d{4}-\d{4} · .* · Aprobado · pendiente de firma$/,
    });
    await u.click(fila!);
    const panel = screen.getByRole("dialog", {
      name: /^Revisión de la solicitud/,
    });
    await u.click(within(panel).getByRole("button", { name: "Firmar cambio" }));
    const confirmar = screen.getByRole("alertdialog");
    const casilla = within(confirmar).queryByRole("checkbox");
    if (casilla) {
      await u.click(
        within(confirmar).getByRole("button", { name: "Firmar y aplicar" }),
      );
      expect(within(confirmar).getByRole("alert")).toHaveTextContent(
        "Confirma que revisaste las alertas",
      );
      await u.click(casilla);
    }
    await u.click(
      within(confirmar).getByRole("button", { name: "Firmar y aplicar" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      /firmada · calendario actualizado$/,
    );
    expect(enrutador.state.location.search).toMatch(/etapa=fir/);
    expect(
      within(screen.getByRole("dialog")).getByText(
        /^Firmada por .* · cambio aplicado$/,
      ),
    ).toBeInTheDocument();
  });

  it("el Director rechaza con motivo y el registro pide confirmar antes de descartar", async () => {
    montarEn("/vacaciones/solicitudes?rol=dgrt");
    const u = userEvent.setup();
    expect(
      await screen.findByText(/Director(a)? de Recursos Técnicos/),
    ).toBeInTheDocument();
    const filas = screen.queryAllByRole("button", { name: /· Pendiente$/ });
    if (filas.length) {
      await u.click(filas[0]!);
      await u.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "Rechazar",
        }),
      );
      const c = screen.getByRole("alertdialog");
      await u.click(within(c).getByRole("button", { name: "Rechazar" }));
      expect(within(c).getByRole("alert")).toHaveTextContent(
        "al menos 10 caracteres",
      );
      await u.type(
        within(c).getByLabelText(/Motivo del rechazo/),
        "Coincide con la cobertura mínima.",
      );
      await u.click(within(c).getByRole("button", { name: "Rechazar" }));
      expect(await screen.findByRole("status")).toHaveTextContent(/rechazada$/);
      await u.keyboard("{Escape}");
    }

    await u.click(screen.getByRole("button", { name: /ver como Registro/ }));
    await u.click(screen.getByRole("button", { name: "Registrar solicitud" }));
    await u.type(
      screen.getByRole("searchbox", { name: "Buscar colaborador" }),
      "a",
    );
    await u.keyboard("{Escape}");
    const aviso = screen.getByRole("alertdialog", {
      name: "¿Descartar esta solicitud?",
    });
    await u.click(
      within(aviso).getByRole("button", { name: "Seguir capturando" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Registrar solicitud de cambio" }),
    ).toBeInTheDocument();
  });
});
