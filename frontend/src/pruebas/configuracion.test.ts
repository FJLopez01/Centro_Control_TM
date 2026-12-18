import { beforeEach, describe, expect, it } from "vitest";
import type { ServicioColaboradores } from "../servicios/contratos";
import {
  generarPlantilla,
  sembrarComisiones,
} from "../servicios/local/colaboradores";
import { crearVacacionesLocal } from "../servicios/local/vacaciones";
import {
  calcularPeriodos,
  dia,
  mapaInhabiles,
} from "../modulos/vacaciones/reglas";

const lista = sembrarComisiones(generarPlantilla(), "2026-12-16");
const servicio = () =>
  crearVacacionesLocal(
    { listar: async () => lista } as unknown as ServicioColaboradores,
    () => new Date(2026, 11, 16, 12),
  );
const periodos = (
  p: Awaited<ReturnType<ReturnType<typeof servicio>["programa"]>>,
) => calcularPeriodos(p.periodos, mapaInhabiles(p.inhabiles), p.licencias);

beforeEach(() => localStorage.clear());

describe("Configuración · catálogo de días inhábiles", () => {
  it("desactivar un festivo recorta el fin de los periodos que lo incluían", async () => {
    const v = servicio();
    const antes = await v.programa();
    const festivo = antes.inhabiles.find((h) =>
      periodos(antes).some((e) => e.a < dia(h.fecha) && e.b > dia(h.fecha)),
    )!;
    const afectado = periodos(antes).find(
      (e) => e.a < dia(festivo.fecha) && e.b > dia(festivo.fecha),
    )!;

    await v.guardarInhabiles(
      antes.inhabiles.map((h) =>
        h.fecha === festivo.fecha ? { ...h, activo: false } : h,
      ),
    );
    const despues = await v.programa();
    expect(
      despues.inhabiles.find((h) => h.fecha === festivo.fecha)!.activo,
    ).toBe(false);
    expect(periodos(despues).find((e) => e.id === afectado.id)!.b).toBeLessThan(
      afectado.b,
    );
  });

  it("rechaza fechas repetidas o sin nombre", async () => {
    const v = servicio();
    const { inhabiles } = await v.programa();
    await expect(
      v.guardarInhabiles([...inhabiles, inhabiles[0]!]),
    ).rejects.toThrow("repetidas o incompletas");
    await expect(
      v.guardarInhabiles([
        ...inhabiles,
        {
          fecha: "2026-06-01",
          nombre: " x ",
          tipo: "emp",
          base: "Acuerdo interno",
          activo: true,
        },
      ]),
    ).rejects.toThrow();
    await expect(
      v.guardarInhabiles([
        ...inhabiles,
        {
          fecha: "2026-02-30",
          nombre: "Día raro",
          tipo: "emp",
          base: "Acuerdo interno",
          activo: true,
        },
      ]),
    ).rejects.toThrow();
  });
});
