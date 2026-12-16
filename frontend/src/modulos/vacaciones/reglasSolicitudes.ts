import { DIRECCIONES } from "../colaboradores/catalogos";
import { nombreCompleto, normalizar } from "../colaboradores/reglas";
import type { Colaborador } from "../colaboradores/tipos";
import {
  dia,
  etiquetaSemestre,
  fechaCorta,
  fechaLarga,
  habiles,
  inhabilesEn,
  rango,
  saldo,
  semestre,
  seisMeses,
  type MapaInhabiles,
  type PeriodoCalculado,
  type Saldo,
} from "./reglas";
import type { EstadoSolicitud, LicenciaMedica, SolicitudCambio } from "./tipos";

export const ETAPAS: readonly (readonly [EstadoSolicitud, string, string])[] = [
  ["pend", "Pendientes", "Paso 1 · Director"],
  ["apr", "Aprobadas", "Pendiente de firma"],
  ["rec", "Rechazadas", "Cerradas"],
  ["fir", "Firmadas", "Cambio aplicado"],
];

export const ETIQUETA_ESTADO: Readonly<Record<EstadoSolicitud, string>> = {
  pend: "Pendiente",
  apr: "Aprobado · pendiente de firma",
  rec: "Rechazado",
  fir: "Firmado",
};

export const enCurso = (s: Pick<SolicitudCambio, "estado">) =>
  s.estado === "pend" || s.estado === "apr";

// ---------- Responsables y roles ----------

export interface Responsable {
  readonly nombre: string;
  readonly cargo: string;
}

/** Titular de una Dirección según la plantilla; la Coordinación General ('cg') firma los cambios. */
export function titular(
  direccion: string,
  plantilla: readonly Colaborador[],
): Responsable {
  const puesto = direccion === "cg" ? "cg" : `${direccion}_dir`;
  const c = plantilla.find((x) => x.puesto === puesto && x.estatus === "act");
  const f = c?.genero === "F";
  const d = DIRECCIONES.find((x) => x.id === direccion);
  const cargo =
    direccion === "cg"
      ? `${f ? "Coordinadora" : "Coordinador"} de la CGOFP`
      : `${f ? "Directora" : "Director"} de ${d?.corto ?? direccion}`;
  return {
    nombre: c
      ? `${c.nombre.split(" ")[0]} ${c.apellidoPaterno}`
      : "Puesto vacante",
    cargo,
  };
}

/** adm = registro (personal administrativo) · una Dirección = su Director · coord = Coordinación de la CGOFP. */
export type Rol = string;
export const ROLES: readonly Rol[] = [
  "adm",
  ...DIRECCIONES.filter((d) => d.id !== "cg").map((d) => d.id),
  "coord",
];

export function etiquetaRol(rol: Rol): string {
  if (rol === "adm") return "Registro";
  if (rol === "coord") return "Coordinación CGOFP";
  return `Director · ${DIRECCIONES.find((d) => d.id === rol)?.numero ?? rol}`;
}

/** Quién aprueba: el Director de su área (la Coordinación aprueba los de la Coordinación General). */
export function puedeAprobar(
  rol: Rol,
  s: SolicitudCambio,
  persona: Colaborador,
): boolean {
  return (
    s.estado === "pend" &&
    (rol === persona.direccion ||
      (rol === "coord" && persona.direccion === "cg"))
  );
}

export function puedeFirmar(rol: Rol, s: SolicitudCambio): boolean {
  return s.estado === "apr" && rol === "coord";
}

/** Solicitudes que ve cada rol: Registro y Coordinación ven todas; cada Director, las de su Dirección. */
export function solicitudesDelRol(
  rol: Rol,
  lista: readonly SolicitudCambio[],
  personas: ReadonlyMap<string, Colaborador>,
): SolicitudCambio[] {
  if (rol === "adm" || rol === "coord") return [...lista];
  return lista.filter((s) => personas.get(s.colaborador)?.direccion === rol);
}

export function coincideSolicitud(
  s: SolicitudCambio,
  persona: Colaborador | undefined,
  busqueda: string,
  direccion: string,
): boolean {
  if (direccion && persona?.direccion !== direccion) return false;
  const q = normalizar(busqueda.trim());
  if (!q) return true;
  const texto = normalizar(
    `${persona ? `${nombreCompleto(persona)} ${persona.numero}` : ""} ${s.folio}`,
  );
  return q.split(/\s+/).every((w) => texto.includes(w));
}

// ---------- Alertas preventivas ----------

export interface Alerta {
  readonly grave: boolean;
  readonly titulo: string;
  readonly detalle: string;
}

export interface Revision {
  readonly alertas: readonly Alerta[];
  readonly critica: boolean;
  /** Días hábiles que descuenta. */
  readonly dias: number;
  readonly semestre: string;
  readonly saldo: Saldo;
  /** Días del periodo original que se liberan dentro del mismo semestre. */
  readonly libera: number;
  /** Saldo disponible contando lo que se libera. */
  readonly disponible: number;
  /** Saldo que quedaría si se aplica. */
  readonly despues: number;
}

interface Contexto {
  readonly personas: ReadonlyMap<string, Colaborador>;
  readonly periodos: readonly PeriodoCalculado[];
  readonly solicitudes: readonly SolicitudCambio[];
  readonly licencias: readonly LicenciaMedica[];
  readonly inhabiles: MapaInhabiles;
}

const corto = (c: Colaborador | undefined) =>
  c ? `${c.nombre.split(" ")[0]} ${c.apellidoPaterno}` : "";

/** Reglas operativas que revisan el Director y la Coordinación antes de aprobar o firmar. */
export function revisar(
  s: Pick<
    SolicitudCambio,
    "id" | "colaborador" | "periodo" | "inicio" | "fin" | "estado"
  >,
  x: Contexto,
  hoy: string,
): Revision {
  const p = x.personas.get(s.colaborador);
  const a = dia(s.inicio),
    b = dia(s.fin);
  const dias = habiles(s.inicio, s.fin, x.inhabiles);
  const k = semestre(s.inicio);
  const propios = x.periodos.filter((e) => e.colaborador === s.colaborador);
  const st = saldo(p?.fechaIngreso ?? hoy, k, propios, hoy);
  const vivo = enCurso(s);
  const original = propios.find((e) => e.id === s.periodo);
  const libera =
    vivo && original && original.semestre === k && !original.licencia
      ? original.dias
      : 0;
  const disponible = st.disponibles + libera;
  const despues = vivo ? disponible - dias : st.disponibles;
  const out: Alerta[] = [];
  const grave = (titulo: string, detalle: string) =>
    out.push({ grave: true, titulo, detalle });

  if (dias !== 5 && dias !== 10)
    grave(
      "Debe ser de 5 o 10 días hábiles",
      `Las fechas suman ${dias} ${dias === 1 ? "día hábil" : "días hábiles"}. Cada periodo es de 5 días efectivos, o de 10 si une los dos periodos del semestre.`,
    );
  if (semestre(s.fin) !== k)
    grave(
      "Cruza de un semestre a otro",
      `Empieza en el ${etiquetaSemestre(k)} y termina en el ${etiquetaSemestre(semestre(s.fin))}. Cada periodo debe quedar dentro de su semestre (ene–jun o jul–dic).`,
    );
  if (vivo && original && original.semestre !== k)
    grave(
      "Cambia de semestre",
      `El ${original.ranura.toLowerCase()} pertenece al ${etiquetaSemestre(original.semestre)}. Los días de un semestre no se pasan al otro: no son acumulables.`,
    );
  if (vivo && despues < 0)
    grave(
      "Saldo del semestre insuficiente",
      `Tendría ${disponible} de ${st.derecho} días en el ${etiquetaSemestre(k)} y pide ${dias}.`,
    );
  if (vivo && p && s.inicio < seisMeses(p.fechaIngreso))
    grave(
      "Aún no cumple 6 meses",
      `Tiene derecho a vacaciones a partir del ${fechaLarga(seisMeses(p.fechaIngreso))}.`,
    );
  const lic = x.licencias.find(
    (l) =>
      l.colaborador === s.colaborador && dia(l.inicio) <= b && dia(l.fin) >= a,
  );
  if (lic)
    grave(
      "Coincide con licencia médica",
      `Tiene licencia ${lic.folio} del ${rango(lic.inicio, lic.fin)}. Las vacaciones se reprograman fuera de esas fechas.`,
    );
  const choque = propios.find(
    (e) => e.id !== s.periodo && e.a <= b && e.b >= a,
  );
  if (choque)
    grave(
      "Se empalma con otro de sus periodos",
      `${choque.ranura} · ${rango(choque.inicio, choque.fin)}.`,
    );

  const festivos = inhabilesEn(s.inicio, s.fin, x.inhabiles);
  if (festivos.length)
    out.push({
      grave: false,
      titulo: `Se extiende por ${festivos.length === 1 ? "un día festivo o inhábil" : `${festivos.length} días festivos o inhábiles`}`,
      detalle: `${festivos.map((h) => `${fechaCorta(h.fecha)} · ${h.nombre}`).join(" · ")}. No se descuentan: el periodo termina más tarde.`,
    });

  // Traslape con compañeros de la misma Dirección y sede (programados o con un cambio en curso).
  const mismoEquipo = (id: string) => {
    const q = x.personas.get(id);
    return (
      id !== s.colaborador &&
      !!p &&
      q?.direccion === p.direccion &&
      q.sede === p.sede
    );
  };
  const quienes = new Set([
    ...x.periodos
      .filter((e) => mismoEquipo(e.colaborador) && e.a <= b && e.b >= a)
      .map((e) => e.colaborador),
    ...x.solicitudes
      .filter(
        (r) =>
          enCurso(r) &&
          r.id !== s.id &&
          mismoEquipo(r.colaborador) &&
          dia(r.inicio) <= b &&
          dia(r.fin) >= a,
      )
      .map((r) => r.colaborador),
  ]);
  const n = quienes.size;
  if (n && p) {
    const dir = DIRECCIONES.find((d) => d.id === p.direccion)?.corto ?? "";
    const nombres = [...quienes]
      .slice(0, 4)
      .map((id) => corto(x.personas.get(id)))
      .join(", ");
    out.push({
      grave: n >= 3,
      titulo: `${n >= 3 ? "Cobertura en riesgo" : "Traslape"} · ${n} ${n === 1 ? "colaborador" : "colaboradores"} de ${dir} en ${p.sede}`,
      detalle: `${nombres}${n > 4 ? ` y ${n - 4} más` : ""} ${n === 1 ? "estará" : "estarán"} fuera en esas fechas.`,
    });
  }
  return {
    alertas: out,
    critica: out.some((x) => x.grave),
    dias,
    semestre: k,
    saldo: st,
    libera,
    disponible,
    despues,
  };
}
