import { hoyIso } from "../../modulos/colaboradores/reglas";
import type { Colaborador } from "../../modulos/colaboradores/tipos";
import { cruces } from "../../modulos/incidencias/reglas";
import { escribirJson, leerJson } from "./almacen";
import {
  TIPO,
  type AvisoCruce,
  type DatosIncidencias,
  type Incidencia,
  type TipoIncidencia,
} from "../../modulos/incidencias/tipos";
import {
  calcularPeriodos,
  dia,
  diaSemana,
  iso,
  mapaInhabiles,
  plantillaVacaciones,
  sumarDias,
} from "../../modulos/vacaciones/reglas";
import type { ProgramaVacaciones } from "../../modulos/vacaciones/tipos";
import type {
  ServicioColaboradores,
  ServicioIncidencias,
  ServicioVacaciones,
} from "../contratos";

const OBSERVACIONES: Record<TipoIncidencia, readonly string[]> = {
  avi: [],
  ofc: [
    "Cobertura de turnos por alta demanda en la estación.",
    "Curso de actualización en normativa de seguridad ferroviaria.",
    "Supervisión de maniobras y revisión de bitácoras de servicio.",
    "Representación en mesa de coordinación interinstitucional.",
  ],
  lor: [
    "Atención de asuntos personales; solicitada con anticipación.",
    "Trámite familiar fuera de la entidad.",
    "Cambio de domicilio.",
  ],
  lmd: [
    "Incapacidad por enfermedad general.",
    "Incapacidad por accidente fuera de servicio.",
    "Reposo por cuidados postoperatorios.",
    "Incapacidad por infección respiratoria.",
  ],
  amo: [
    "Se le exhorta a corregir la conducta señalada; la reincidencia ameritará acta administrativa.",
  ],
  act: [
    "Hechos ocurridos durante el turno; se levanta acta con testigos de asistencia y se da vista al área jurídica.",
  ],
};
const AVISOS: Readonly<Record<string, string>> = {
  "Falta injustificada":
    "Sin registro de asistencia ni justificante en la jornada.",
  Retardo: "Registro de entrada fuera de la tolerancia de 15 minutos.",
  "Omisión de registro":
    "Omitió el registro de salida; el jefe inmediato confirma la jornada.",
  "Salida anticipada":
    "Se retiró antes del término del turno sin autorización.",
};
const PESOS: readonly TipoIncidencia[] = [
  "avi",
  "avi",
  "avi",
  "avi",
  "avi",
  "ofc",
  "ofc",
  "ofc",
  "lor",
  "lor",
  "lmd",
  "lmd",
  "lmd",
  "amo",
  "amo",
  "act",
];
const CLAVE_REGISTRADAS = "cgofp.incidencias.registradas";
const LIMITE_KB = 10 * 1024;
const corto = (c: Colaborador) => `${c.nombre} ${c.apellidoPaterno}`;
const LUGARES = [
  "Mérida",
  "Cancún",
  "S.F. Campeche",
  "Palenque",
  "Chetumal",
  "Valladolid",
  "Escárcega",
];

/**
 * Bitácora sintética determinista del año en curso. Datos de prueba: con el API vendrá del servidor.
 * Las licencias médicas que cruzan vacaciones son las mismas que usa el módulo Vacaciones; las demás
 * licencias generadas evitan los periodos programados, así ambos módulos cuentan los mismos cruces.
 */
export function sembrarIncidencias(
  lista: readonly Colaborador[],
  programa: ProgramaVacaciones,
  hoy: string,
  semilla = 9173,
  registradas: readonly Incidencia[] = [],
): DatosIncidencias {
  let s = semilla;
  const azar = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const elegir = <T>(a: readonly T[]): T => a[Math.floor(azar() * a.length)]!;
  const año = hoy.slice(0, 4);
  const m = mapaInhabiles(programa.inhabiles);
  const periodos = calcularPeriodos(programa.periodos, m, programa.licencias);
  const habil = (n: number) => diaSemana(n) < 5 && !m.has(iso(n));
  const gente = plantillaVacaciones(lista);
  const frecuentes = gente.slice(0, 40);
  const cuenta: Partial<Record<TipoIncidencia, number>> = {};
  const incidencias: Incidencia[] = [];

  const folio = (t: TipoIncidencia, p: Colaborador, n: number) => {
    const z = (k: number) => String(n).padStart(k, "0");
    return {
      avi: `AVI-${año}-${z(4)}`,
      ofc: `CGOFP/${p.direccion.toUpperCase()}/OC-${z(3)}/${año}`,
      lor: `LO-${año}-${z(3)}`,
      // Cuatro dígitos y desde 0100, para no chocar con los folios que siembra Vacaciones (0041…).
      lmd: `LM-${año}-${String(n + 100).padStart(4, "0")}`,
      amo: `CGOFP/AM-${z(3)}/${año}`,
      act: `ACTA-ADM-${z(3)}/${año}`,
    }[t];
  };
  const crear = (
    t: TipoIncidencia,
    p: Colaborador,
    inicio: string,
    fin: string,
    extra: Partial<Incidencia> = {},
  ) => {
    const T = TIPO[t];
    cuenta[t] = (cuenta[t] ?? 0) + 1;
    const desfase =
      t === "ofc" || t === "lor"
        ? -Math.floor(azar() * 5)
        : Math.floor(azar() * 3) + (t === "lmd" ? 1 : 0);
    const registro = [sumarDias(inicio, desfase), hoy].sort()[0]!;
    const subtipo = elegir(T.subtipos);
    const texto =
      t === "ofc"
        ? elegir(LUGARES.filter((x) => x !== p.sede))
        : t === "act"
          ? `${corto(elegir(gente))} y ${corto(elegir(gente))}`
          : "";
    incidencias.push({
      id: `i${incidencias.length}`,
      folio: folio(t, p, cuenta[t]! * (t === "avi" ? 7 : 3) + 11),
      tipo: t,
      colaborador: p.id,
      registro,
      inicio,
      fin,
      subtipo,
      texto,
      observaciones: t === "avi" ? AVISOS[subtipo]! : elegir(OBSERVACIONES[t]),
      referencia: `${elegir(["Memorándum", "Oficio de solicitud", "Volante de control"])} ${p.direccion.toUpperCase()}/${1000 + Math.floor(azar() * 900)}/${año}`,
      pdf: {
        nombre: `${T.sigla}_${p.numero}_${inicio}.pdf`,
        kb: 90 + Math.floor(azar() * 1700),
        paginas:
          T.paginas[0] + Math.floor(azar() * (T.paginas[1] - T.paginas[0] + 1)),
      },
      ...extra,
    });
  };

  const primero = dia(`${año}-01-05`),
    ultimo = dia(hoy) - 3;
  for (let k = 0; k < 62 && frecuentes.length; k++) {
    const t = elegir(PESOS),
      p = elegir(frecuentes);
    let x = primero + Math.floor(azar() * Math.max(1, ultimo - primero));
    while (!habil(x)) x++;
    const inicio = iso(Math.min(x, ultimo));
    const largo =
      t === "ofc"
        ? 1 + Math.floor(azar() * 5)
        : t === "lor"
          ? Math.floor(azar() * 6)
          : t === "lmd"
            ? 1 + Math.floor(azar() * 9)
            : 0;
    const fin = sumarDias(inicio, largo);
    if (t === "lmd" && cruces(p.id, inicio, fin, periodos, m).length) continue;
    crear(t, p, inicio, fin);
  }
  // Dos ausencias en curso, para que «Fuera hoy» muestre el caso de uso.
  const [, uno, dos] = frecuentes;
  if (uno && dos) {
    crear("ofc", uno, sumarDias(hoy, -2), sumarDias(hoy, 3));
    crear("lor", dos, sumarDias(hoy, -1), sumarDias(hoy, 2));
  }
  for (const l of programa.licencias) {
    const p = lista.find((c) => c.id === l.colaborador);
    if (p)
      crear("lmd", p, l.inicio, l.fin, {
        folio: l.folio,
        subtipo: "ISSSTE",
        observaciones: "Incapacidad programada por cirugía; reposo postoperatorio.",
      });
  }

  incidencias.push(...registradas);
  const avisos: AvisoCruce[] = incidencias
    .filter((r) => r.tipo === "lmd")
    .flatMap((r) =>
      cruces(r.colaborador, r.inicio, r.fin, periodos, m).map((c, i) => ({
        id: `a${r.id}_${i}`,
        incidencia: r.id,
        colaborador: r.colaborador,
        periodo: c.periodo.id,
        dias: c.dias,
        estado: programa.solicitudes.some((x) => x.periodo === c.periodo.id)
          ? "rep"
          : "env",
        fecha: r.registro,
      })),
    );
  return { incidencias, avisos };
}

export function crearIncidenciasLocal(
  colaboradores: ServicioColaboradores,
  vacaciones: ServicioVacaciones,
  ahora: () => Date = () => new Date(),
): ServicioIncidencias {
  const registradas = () =>
    leerJson<Incidencia[]>("local", CLAVE_REGISTRADAS) ?? [];
  const leer = async () => {
    const [lista, programa] = await Promise.all([
      colaboradores.listar(),
      vacaciones.programa(),
    ]);
    return {
      lista,
      datos: sembrarIncidencias(
        lista,
        programa,
        hoyIso(ahora()),
        undefined,
        registradas(),
      ),
    };
  };
  // shortcut: solo se guardan los datos del PDF (nombre, peso, páginas), no el archivo; con el API se sube al servidor.
  return {
    listar: async () => (await leer()).datos,

    async registrar(n) {
      const { lista, datos } = await leer();
      const hoy = hoyIso(ahora());
      const T = TIPO[n.tipo];
      const fecha = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f);
      const folio = n.folio.trim().toUpperCase();
      if (!T || !lista.some((c) => c.id === n.colaborador))
        throw new Error("Datos de la incidencia incompletos.");
      if (
        folio.length < 4 ||
        !fecha(n.registro) ||
        n.registro > hoy ||
        !fecha(n.inicio) ||
        !fecha(n.fin) ||
        n.fin < n.inicio ||
        (!T.rango && n.fin !== n.inicio) ||
        !T.subtipos.includes(n.subtipo) ||
        (T.etiquetaTexto && n.texto.trim().length < 3) ||
        n.observaciones.trim().length < 10
      )
        throw new Error("Datos de la incidencia incompletos.");
      if (!/\.pdf$/i.test(n.pdf.nombre) || n.pdf.kb > LIMITE_KB)
        throw new Error("El documento debe ser un .PDF de hasta 10 MB.");
      if (datos.incidencias.some((r) => r.tipo === n.tipo && r.folio === folio))
        throw new Error(`Ya existe un registro con el folio ${folio}.`);
      const incidencia: Incidencia = {
        ...n,
        id: `n${Date.now()}`,
        folio,
        texto: T.etiquetaTexto ? n.texto.trim() : "",
        observaciones: n.observaciones.trim(),
        referencia: n.referencia.trim() || "Sin referencia adicional",
      };
      escribirJson("local", CLAVE_REGISTRADAS, [...registradas(), incidencia]);
      const despues = await leer();
      return {
        incidencia,
        avisos: despues.datos.avisos.filter(
          (a) => a.incidencia === incidencia.id,
        ),
      };
    },
  };
}
