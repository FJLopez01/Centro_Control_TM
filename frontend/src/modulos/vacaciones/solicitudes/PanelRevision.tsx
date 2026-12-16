import { useRef } from "react";
import { Link } from "react-router";
import { X } from "lucide-react";
import { Capa } from "../../../componentes/Capa";
import { useDialogo } from "../../../componentes/useDialogo";
import { useMenosMovimiento } from "../../../utilidades/movimiento";
import { DIRECCIONES } from "../../colaboradores/catalogos";
import { iniciales, nombreCompleto } from "../../colaboradores/reglas";
import type { Colaborador } from "../../colaboradores/tipos";
import { colorDe, nombreCorto } from "../calendario/VistasCalendario";
import {
  DIAS_SEMANA,
  dia,
  diaSemana,
  etiquetaSemestre,
  fechaLarga,
  fechaMedia,
  iso,
  rango,
} from "../reglas";
import {
  ETIQUETA_ESTADO,
  enCurso,
  puedeAprobar,
  puedeFirmar,
  type Responsable,
  type Revision,
  type Rol,
} from "../reglasSolicitudes";
import type { SolicitudCambio } from "../tipos";
import type { DatosVacaciones } from "../usePrograma";

export type Accion = "apr" | "rec" | "fir";

interface Props {
  readonly solicitud: SolicitudCambio;
  readonly persona: Colaborador;
  readonly revision: Revision;
  readonly datos: DatosVacaciones;
  readonly rol: Rol;
  readonly director: Responsable;
  readonly coordinacion: Responsable;
  /** Hay una confirmación abierta encima: Escape la cierra a ella, no al panel. */
  readonly bloqueado: boolean;
  readonly alCerrar: () => void;
  readonly alActuar: (a: Accion) => void;
}

export function PanelRevision({
  solicitud: s,
  persona: p,
  revision: r,
  datos,
  rol,
  director,
  coordinacion,
  bloqueado,
  alCerrar,
  alActuar,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  useDialogo(panel, () => !bloqueado && alCerrar());
  const reducido = useMenosMovimiento();
  const dir = DIRECCIONES.find((d) => d.id === p.direccion);
  const { col } = colorDe(p);
  const vivo = enCurso(s);
  const original = datos.periodos.find((e) => e.id === s.periodo);
  const ranura = original?.ranura ?? "Periodo";
  const a = dia(s.inicio),
    b = dia(s.fin),
    natural = b - a + 1;
  const aprobar = puedeAprobar(rol, s, p),
    firmar = puedeFirmar(rol, s);

  const ruta = [
    {
      l: "Solicitud registrada",
      quien: `${s.canal} · registró ${s.registro}`,
      fecha: s.fechaSolicitud,
      cls: "done",
    },
    {
      l: "Aprobación del Director",
      quien: `${director.nombre} · ${director.cargo}`,
      fecha: s.fechaResolucion,
      cls: s.estado === "pend" ? "cur" : s.estado === "rec" ? "rej" : "done",
    },
    {
      l: "Firma de la Coordinación",
      quien: `${coordinacion.nombre} · ${coordinacion.cargo}`,
      fecha: s.fechaFirma,
      cls:
        s.estado === "apr"
          ? "cur"
          : s.estado === "fir"
            ? "done"
            : s.estado === "rec"
              ? "off"
              : "",
    },
    {
      l: "Cambio aplicado",
      quien: "Calendario y saldo actualizados",
      fecha: s.fechaFirma,
      cls: s.estado === "fir" ? "done" : s.estado === "rec" ? "off" : "",
    },
  ];
  const espera =
    s.estado === "pend" && !aprobar
      ? `Espera la aprobación de ${director.nombre} (${director.cargo}). La firma solo es posible después.`
      : s.estado === "apr" && !firmar
        ? `Ya está aprobada por ${s.resolvio}. Falta la firma de ${coordinacion.nombre}, ${coordinacion.cargo}.`
        : "";

  // Franja de días: tres antes y tres después del periodo, con quién más de la Dirección estará fuera.
  const a0 = a - 3,
    b0 = b + 3,
    columnas = `repeat(${b0 - a0 + 1}, minmax(0, 1fr))`;
  const barra = (x: number, y: number) =>
    `${Math.max(x, a0) - a0 + 1} / ${Math.min(y, b0) - a0 + 2}`;
  const dias = [];
  for (let n = a0; n <= b0; n++) {
    const f = iso(n),
      h = datos.inhabiles.get(f),
      finde = diaSemana(n) > 4,
      dentro = n >= a && n <= b;
    const cls = [
      dentro && "in",
      dentro && (finde || h ? "rest" : "eff"),
      finde && "we",
      h && "hol",
    ]
      .filter(Boolean)
      .join(" ");
    dias.push({
      n,
      f,
      cls,
      titulo: h?.nombre ?? (finde ? "Fin de semana" : ""),
      letra: (DIAS_SEMANA[diaSemana(n)] ?? "")[0],
    });
  }
  const companeros = datos.periodos
    .filter(
      (e) =>
        e.colaborador !== p.id &&
        datos.personas.get(e.colaborador)?.direccion === p.direccion &&
        e.a <= b0 &&
        e.b >= a0,
    )
    .map((e) => ({ e, q: datos.personas.get(e.colaborador)! }))
    .sort(
      (x, y) =>
        Number(y.q.sede === p.sede) - Number(x.q.sede === p.sede) ||
        x.e.a - y.e.a,
    )
    .slice(0, 7);
  const enCalendario = `/vacaciones/calendario?vista=semana&fecha=${s.inicio}${vivo ? `&periodo=q${s.id}` : s.estado === "fir" ? `&periodo=${s.periodo}` : ""}`;

  return (
    <Capa>
      <div className="vac">
        <div
          className="ov"
          onClick={() => !bloqueado && alCerrar()}
          aria-hidden="true"
        />
        <aside
          className="dw wide"
          role="dialog"
          aria-modal="true"
          aria-label={`Revisión de la solicitud ${s.folio}`}
          ref={panel}
        >
          <div className="rv-h">
            <div>
              <small className="num">
                {s.folio} · Cambio del {ranura.toLowerCase()}
              </small>
              <b className="disp">Revisión de solicitud</b>
            </div>
            <span className={`ve big ${s.estado}`}>
              {ETIQUETA_ESTADO[s.estado]}
            </span>
            <button
              className="x-btn"
              type="button"
              aria-label="Cerrar revisión"
              onClick={alCerrar}
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="dw-b">
            <div className="rv-p">
              <span className="dw-av" style={{ background: col }}>
                {iniciales(p)}
              </span>
              <div>
                <b>{nombreCompleto(p)}</b>
                <small>
                  <span className="num">N.º {p.numero}</span> · {dir?.numero} ·{" "}
                  {dir?.corto} · {p.denominacion} · {p.sede}
                </small>
              </div>
              <span className="cn app">{s.canal}</span>
            </div>
            <ol className="rv-route" aria-label="Ruta de autorización">
              {ruta.map((x, i) => (
                <li key={x.l} className={x.cls}>
                  <i className="num">{i + 1}</i>
                  <div>
                    <b>{x.l}</b>
                    <small>{x.quien}</small>
                    <em className="num">
                      {x.fecha ? fechaMedia(x.fecha) : ""}
                    </em>
                  </div>
                </li>
              ))}
            </ol>
            <div className="rv-hero">
              <span className="lb">
                Nuevas fechas solicitadas · {etiquetaSemestre(r.semestre)}
              </span>
              <b className="disp">{rango(s.inicio, s.fin, true)}</b>
              <span className="rv-orig">
                Sustituye a:{" "}
                <s>
                  {ranura} · {rango(s.original.inicio, s.original.fin, true)}
                </s>
              </span>
            </div>
            <div className="rv-g">
              <div
                className={`eff ${r.dias === 5 || r.dias === 10 ? "ok" : "neg"}`}
              >
                <span>Días efectivos descontados</span>
                <b className="disp num">{r.dias}</b>
                <small>5 días por periodo, o 10 si une dos</small>
              </div>
              <div>
                <span>Rango en calendario</span>
                <b className="disp">
                  {natural} {natural === 1 ? "día" : "días"} en calendario
                </b>
                <small>{natural - r.dias} de descanso no descontados</small>
              </div>
              <div>
                <span>Saldo disponible</span>
                <b className="disp num">
                  {r.saldo.derecho
                    ? `${r.disponible} de ${r.saldo.derecho}`
                    : "Sin derecho"}
                </b>
                <small>
                  {etiquetaSemestre(r.semestre)}
                  {r.libera
                    ? ` · incluye los ${r.libera} del periodo que se libera`
                    : ""}
                </small>
              </div>
              <div className={vivo ? (r.despues < 0 ? "neg" : "pos") : ""}>
                <span>Saldo si se aprueba</span>
                <b className="disp num">{vivo ? r.despues : "—"}</b>
                <small>
                  {vivo
                    ? r.despues < 0
                      ? "días · no alcanza"
                      : "días quedarían en el semestre"
                    : `Cambio ${s.estado === "fir" ? "aplicado" : "cerrado"}`}
                </small>
              </div>
              <div>
                <span>Fecha de solicitud</span>
                <b>{fechaLarga(s.fechaSolicitud)}</b>
              </div>
              <div className={s.resolvio ? "" : "none"}>
                <span>Paso 1 · {director.cargo}</span>
                <b>
                  {s.resolvio
                    ? `${s.resolvio} · ${fechaMedia(s.fechaResolucion)}`
                    : "Sin autorizar"}
                </b>
              </div>
              <div className={s.firmo ? "" : "none"}>
                <span>Paso 2 · Firma de la Coordinación</span>
                <b>
                  {s.firmo
                    ? `${s.firmo} · ${fechaMedia(s.fechaFirma)}`
                    : s.estado === "apr"
                      ? "Pendiente de firma"
                      : s.estado === "rec"
                        ? "No aplica"
                        : "Después de la aprobación"}
                </b>
              </div>
              <div>
                <span>Estado</span>
                <b>
                  <span className={`ve ${s.estado}`}>
                    {ETIQUETA_ESTADO[s.estado]}
                  </span>
                </b>
              </div>
            </div>
            <div className="rv-al">
              <span className="lb">
                Alertas preventivas y reglas operativas
              </span>
              {r.alertas.length ? (
                r.alertas.map((x, i) => (
                  <div
                    key={x.titulo}
                    className={`alc ${x.grave ? "crit" : "warn"}`}
                    style={{ animationDelay: `${reducido ? 0 : i * 0.06}s` }}
                  >
                    <i aria-hidden="true">{x.grave ? "!" : "i"}</i>
                    <div>
                      <b>{x.titulo}</b>
                      <span>{x.detalle}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="alc ok">
                  <i aria-hidden="true">✓</i>
                  <div>
                    <b>Sin alertas</b>
                    <span>
                      Periodo válido de 5 días (o 10 si une dos), dentro de su
                      semestre, con saldo y sin licencias ni traslapes.
                    </span>
                  </div>
                </div>
              )}
            </div>
            <div className="rv-gt">
              <div className="rv-gt-h">
                <span className="lb">
                  Quién más estará fuera · {dir?.numero} · {dir?.corto}
                </span>
                <Link className="pill-btn ghost" to={enCalendario}>
                  Abrir en el calendario
                </Link>
              </div>
              <div className="gt">
                <div className="gt-d" style={{ gridTemplateColumns: columnas }}>
                  {dias.map((x) => (
                    <span key={x.n} className={x.cls} title={x.titulo}>
                      <small>{x.letra}</small>
                      {Number(x.f.slice(8))}
                    </span>
                  ))}
                </div>
                <div className="gt-r me">
                  <span className="gt-n">{nombreCorto(p)}</span>
                  <div
                    className="gt-t"
                    style={{ gridTemplateColumns: columnas }}
                  >
                    <i style={{ gridColumn: barra(a, b) }} />
                  </div>
                </div>
                {companeros.map(({ e, q }) => (
                  <div
                    key={e.id}
                    className={`gt-r${q.sede === p.sede ? " same" : ""}`}
                  >
                    <span className="gt-n">
                      {nombreCorto(q)}
                      <small>{q.sede}</small>
                    </span>
                    <div
                      className="gt-t"
                      style={{ gridTemplateColumns: columnas }}
                    >
                      <i
                        style={{ gridColumn: barra(e.a, e.b) }}
                        title={`${e.ranura} · ${rango(e.inicio, e.fin)}`}
                      />
                    </div>
                  </div>
                ))}
                <p className="og-tip" style={{ marginTop: 6 }}>
                  <i className="gt-k eff" />
                  Día efectivo · <i className="gt-k rest" />
                  Descanso, festivo o inhábil (no descuenta)
                  {companeros.length > 0 && " · resaltados: misma sede"}
                </p>
              </div>
            </div>
            <div className="rv-two">
              <div>
                <span className="lb">Motivo del colaborador</span>
                <p className="og-p-txt">{s.motivo}</p>
                {s.motivoRechazo && (
                  <>
                    <span
                      className="lb"
                      style={{ marginTop: 10, display: "block" }}
                    >
                      Motivo del rechazo
                    </span>
                    <p className="og-p-txt">{s.motivoRechazo}</p>
                  </>
                )}
              </div>
              <div>
                <span className="lb">Historial</span>
                <ol className="rv-hi">
                  {s.historial.map((h, i) => (
                    <li
                      key={i}
                      className={i === s.historial.length - 1 ? "last" : ""}
                    >
                      <b>{h.texto}</b>
                      <small className="num">{fechaMedia(h.fecha)}</small>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
          <div className="dw-f">
            {aprobar && (
              <button
                className="pill-btn ghost lg red-t"
                type="button"
                onClick={() => alActuar("rec")}
              >
                Rechazar
              </button>
            )}
            {espera && <span className="rv-wait">{espera}</span>}
            <span style={{ flex: 1 }} />
            {aprobar && (
              <button
                className="pill-btn lg go"
                type="button"
                onClick={() => alActuar("apr")}
              >
                Aprobar
              </button>
            )}
            {firmar && (
              <button
                className="pill-btn lg"
                type="button"
                onClick={() => alActuar("fir")}
              >
                Firmar cambio
              </button>
            )}
          </div>
        </aside>
      </div>
    </Capa>
  );
}
