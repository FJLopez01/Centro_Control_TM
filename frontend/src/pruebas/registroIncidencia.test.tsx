import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { hoyIso } from "../modulos/colaboradores/reglas";
import { sumarDias } from "../modulos/vacaciones/reglas";
import { crearServiciosLocales } from "../servicios/local";
import { montarEn } from "./montar";

const pdf = (nombre = "aviso.pdf") =>
  new File(["%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n"], nombre, {
    type: "application/pdf",
  });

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
  URL.createObjectURL = () => "blob:prueba";
  URL.revokeObjectURL = () => {};
});

describe("Incidencias · Registro (servicio local)", () => {
  it("una licencia médica sobre vacaciones genera su aviso y rechaza folios repetidos", async () => {
    const s = crearServiciosLocales();
    const hoy = hoyIso(new Date());
    const { periodos } = await s.vacaciones.programa();
    const v = periodos.find((x) => x.inicio > hoy)!;
    const nueva = {
      tipo: "lmd" as const,
      colaborador: v.colaborador,
      folio: "lm-prueba-1",
      registro: hoy,
      inicio: v.inicio,
      fin: sumarDias(v.inicio, 2),
      subtipo: "IMSS",
      texto: "",
      observaciones: "Incapacidad por enfermedad general.",
      referencia: "",
      pdf: { nombre: "lm.pdf", kb: 120, paginas: 1 },
    };
    const r = await s.incidencias.registrar(nueva);
    expect(r.incidencia.folio).toBe("LM-PRUEBA-1");
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0]!.periodo).toBe(v.id);
    const d = await s.incidencias.listar();
    expect(d.incidencias.some((x) => x.id === r.incidencia.id)).toBe(true);
    expect(d.avisos.some((x) => x.id === r.avisos[0]!.id)).toBe(true);
    await expect(s.incidencias.registrar(nueva)).rejects.toThrow("LM-PRUEBA-1");
    await expect(
      s.incidencias.registrar({
        ...nueva,
        folio: "LM-PRUEBA-2",
        pdf: { nombre: "lm.docx", kb: 1, paginas: 1 },
      }),
    ).rejects.toThrow(".PDF");
  });
});

describe("Incidencias · Registro en 3 pasos", () => {
  it("valida cada paso, rechaza lo que no es PDF y deja el registro en la bitácora", async () => {
    montarEn("/incidencias/bitacora");
    const u = userEvent.setup();
    await u.click(
      await screen.findByRole("button", { name: "Registrar incidencia" }),
    );
    const md = screen.getByRole("dialog", { name: "Registrar incidencia" });

    await u.click(within(md).getByRole("button", { name: "Continuar" }));
    expect(
      within(md).getByText(
        "Elige al colaborador al que corresponde la incidencia.",
      ),
    ).toBeInTheDocument();
    await u.click(within(md).getAllByRole("option")[0]!);
    await u.click(within(md).getByRole("button", { name: "Continuar" }));

    await u.click(
      within(md).getByRole("radio", { name: /Aviso de incidencia/ }),
    );
    await u.type(within(md).getByLabelText(/Folio del aviso/), "avi-9-0001");
    fireEvent.change(within(md).getByLabelText(/Fecha del evento/), {
      target: { value: hoyIso(new Date()) },
    });
    await u.click(within(md).getByRole("radio", { name: "Retardo" }));
    await u.type(
      within(md).getByLabelText(/Descripción de la incidencia/),
      "Corto",
    );
    await u.click(within(md).getByRole("button", { name: "Continuar" }));
    expect(
      within(md).getByText("Escribe al menos 10 caracteres."),
    ).toBeInTheDocument();
    await u.type(
      within(md).getByLabelText(/Descripción de la incidencia/),
      " registro de entrada tardío.",
    );
    await u.click(within(md).getByRole("button", { name: "Continuar" }));

    await u.click(
      within(md).getByRole("button", { name: "Guardar incidencia" }),
    );
    expect(
      within(md).getByText("Adjunta el documento .PDF de la incidencia."),
    ).toBeInTheDocument();
    const entrada = within(md).getByLabelText("Elegir documento PDF");
    fireEvent.change(entrada, {
      target: { files: [new File(["hola"], "constancia.docx")] },
    });
    expect(await within(md).findByText(/Solo se aceptan/)).toBeInTheDocument();
    fireEvent.change(entrada, { target: { files: [pdf()] } });
    expect(await within(md).findByText("Formato válido")).toBeInTheDocument();
    expect(within(md).getByText("AVI-9-0001")).toBeInTheDocument();

    await u.click(
      within(md).getByRole("button", { name: "Guardar incidencia" }),
    );
    expect(
      await within(md).findByText("Incidencia registrada"),
    ).toBeInTheDocument();
    await u.click(
      within(md).getByRole("button", { name: "Ver en la bitácora" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await u.type(
      screen.getByRole("searchbox", { name: "Buscar en la bitácora" }),
      "AVI-9-0001",
    );
    expect(await screen.findByText("1 registro")).toBeInTheDocument();
  });

  it("pide confirmación antes de descartar lo capturado", async () => {
    montarEn("/incidencias/expedientes");
    const u = userEvent.setup();
    await u.click(
      await screen.findByRole("button", {
        name: "Registrar para esta persona",
      }),
    );
    const md = screen.getByRole("dialog", { name: "Registrar incidencia" });
    expect(within(md).getByText("Paso 2 de 3")).toBeInTheDocument();
    await u.click(
      within(md).getByRole("radio", { name: /Acta administrativa/ }),
    );
    await u.click(within(md).getByRole("button", { name: "Cerrar" }));
    await u.click(screen.getByRole("button", { name: "Seguir capturando" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await u.keyboard("{Escape}");
    await u.click(screen.getByRole("button", { name: "Descartar incidencia" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
