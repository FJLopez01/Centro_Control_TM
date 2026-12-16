import { useRef } from "react";
import { Link } from "react-router";
import { X } from "lucide-react";
import { Capa } from "../../../componentes/Capa";
import { useDialogo } from "../../../componentes/useDialogo";
import { useMenosMovimiento } from "../../../utilidades/movimiento";
import { DIRECCIONES } from "../../colaboradores/catalogos";
import { iniciales, nombreCompleto } from "../../colaboradores/reglas";
import { colorDe } from "../calendario/VistasCalendario";
import { dia, fechaLarga, rango, type PeriodoCalculado } from "../reglas";
import {
  celdaSemestre,
  etiquetaEstado,
  textoAntiguedad,
  type FilaVacacionista,
} from "../reglasVacacionista";
import type { EstadoSolicitud, LicenciaMedica } from "../tipos";

const ESTADO_SOLICITUD: Readonly<Record<EstadoSolicitud, string>> = {
  pend: "Pendiente",
  apr: "Aprobado · pendiente de firma",
  rec: "Rechazado",
  fir: "Firmado",
};

interface Props {
  readonly fila: FilaVacacionista;
  readonly año: number;
  readonly hoy: string;
  readonly periodos: readonly PeriodoCalculado[];
  readonly licencias: readonly LicenciaMedica[];
  readonly alCerrar: () => void;
}

/** Cómo se gana el derecho del año, según la fecha en que cumple seis meses. */
function notaDerecho(seis: string, año: number): string {
  if (seis <= `${año}-01-01`)
    return `Derecho completo: 10 días por semestre (20 al año). Cumplió 6 meses el ${fechaLarga(seis)}.`;
  if (seis <= `${año}-06-30`)
    return `Cumple 6 meses el ${fechaLarga(seis)}: conserva 10 días en el Semestre 1 aunque sea el último mes, y 10 en el Semestre 2.`;
  if (seis <= `${año}-12-31`)
    return `Cumple 6 meses el ${fechaLarga(seis)}: tiene 10 días en el Semestre 2 y puede usarlos desde esa fecha.`;
  return `Tendrá derecho a vacaciones a partir del ${fechaLarga(seis)}.`;
}

function estadoPeriodo(
  p: PeriodoCalculado,
  T: number,
): readonly [string, string] {
  if (p.licencia) return ["Reprogramar · licencia", "lic"];
  if (p.a <= T && p.b >= T) return ["En curso", "on"];
  if (p.b < T) return ["Disfrutado", "past"];
  return p.solicitud ? ["Modificado", "fir"] : ["Programado", "apr"];
}

/** Saldo de un colaborador en el año: anillo de días usados, semestres, periodos y solicitudes. */
export function PanelSaldo({
  fila: f,
  año,
  hoy,
  periodos,
  licencias,
  alCerrar,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  useDialogo(panel, alCerrar);
  const reducido = useMenosMovimiento();

  const p = f.persona;
  const dir = DIRECCIONES.find((d) => d.id === p.direccion);
  const { col } = colorDe(p);
  const T = dia(hoy);
  const abiertos = [f.s1, f.s2].reduce(
    (n, s) => n + (s.cerrado ? 0 : Math.max(0, s.disponibles)),
    0,
  );
  const perdidos = f.s1.perdidos + f.s2.perdidos;
  const delAño = [...f.s1.periodos, ...f.s2.periodos].sort((x, y) => x.a - y.a);
  const suyas = licencias.filter((l) => l.colaborador === p.id);
  const grados = f.derecho ? Math.round((f.ocupados / f.derecho) * 360) : 0;
  // El calendario abre en el siguiente periodo o, si no hay, en el primero del año.
  const destino = f.proximo ?? delAño[0];
  const enCalendario = destino
    ? `/vacaciones/calendario?fecha=${destino.inicio.slice(0, 8)}01&periodo=${destino.id}`
    : "/vacaciones/calendario";
  const ranuraDe = (id: string) =>
    periodos.find((x) => x.id === id)?.ranura ?? "Periodo";

  return (
    <Capa>
      <div className="vac">
        <div className="ov" onClick={alCerrar} aria-hidden="true" />
        <aside
          className="dw"
          role="dialog"
          aria-modal="true"
          aria-label="Saldo de vacaciones"
          ref={panel}
        >
          <div className="dw-band" style={{ background: col }}>
            <span className="dw-dir">
              {dir?.numero} · {dir?.corto}
            </span>
            <button
              className="x-btn lt"
              type="button"
              aria-label="Cerrar"
              onClick={alCerrar}
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="dw-who">
            <span className="dw-av" style={{ background: col }}>
              {iniciales(p)}
            </span>
            <div>
              <b className="disp">{nombreCompleto(p)}</b>
              <small>
                <span className="num">N.º {p.numero}</span> · {p.denominacion} ·{" "}
                {p.sede}
              </small>
            </div>
          </div>
          <div className="dw-b">
            <div className="vp-ring">
              <div
                className="ring"
                style={{
                  background: `conic-gradient(#0F7B62 ${grados}deg, rgba(23,22,26,.08) 0)`,
                }}
              >
                <div>
                  <b className="disp num">{f.ocupados}</b>
                  <small>de {f.derecho} usados</small>
                </div>
              </div>
              <div className="vp-tx">
                <span
                  className={`ve ${f.estado}`}
                  style={{ alignSelf: "flex-start" }}
                >
                  {etiquetaEstado(f.estado, f.sinDerechoAun)}
                </span>
                <b className="disp">Año {año}</b>
                <span>
                  <b className="num">{abiertos}</b> días disponibles en
                  semestres abiertos
                </span>
                <small>{notaDerecho(f.s1.seisMeses, año)}</small>
                <small>
                  Ingreso a Tren Maya: {fechaLarga(p.fechaIngreso)} ·{" "}
                  {textoAntiguedad(f.antiguedad)}
                </small>
              </div>
            </div>
            <div className="vp-sems">
              {[f.s1, f.s2].map((s) => {
                const c = celdaSemestre(s, hoy);
                return (
                  <div key={s.clave} className={`vp-sem ${c.clase}`}>
                    <b>
                      Semestre {s.clave.slice(5)} ·{" "}
                      {s.clave.endsWith("1")
                        ? "enero a junio"
                        : "julio a diciembre"}{" "}
                      {año}
                    </b>
                    <span className="bk">
                      {c.bloques.map((x, i) => (
                        <i key={i} className={x.clase} title={x.titulo} />
                      ))}
                    </span>
                    <span>
                      {s.derecho
                        ? `${s.disponibles} de ${s.derecho} días disponibles`
                        : "Sin derecho"}
                    </span>
                    <small>{c.nota}</small>
                  </div>
                );
              })}
            </div>
            {perdidos > 0 && (
              <p className="vp-note">
                {perdidos} {perdidos === 1 ? "día venció" : "días vencieron"}{" "}
                sin usarse al cerrar el semestre (no se acumulan).
              </p>
            )}
            {suyas.length > 0 && (
              <div className="alc crit">
                <i aria-hidden="true">!</i>
                <div>
                  <b>Reprogramación por licencia médica</b>
                  {suyas.map((l) => (
                    <span key={l.id}>
                      {l.folio} · {rango(l.inicio, l.fin)}
                    </span>
                  ))}
                  <span>
                    El periodo afectado no descuenta saldo; se elige nueva fecha
                    con una solicitud de cambio.
                  </span>
                </div>
              </div>
            )}
            <div className="dw-co">
              <span className="lb">Periodos de {año}</span>
              {delAño.length ? (
                delAño.map((x, i) => {
                  const [texto, clase] = estadoPeriodo(x, T);
                  return (
                    <div
                      key={x.id}
                      className={`vp-per ${clase}`}
                      style={{ animationDelay: `${reducido ? 0 : i * 0.05}s` }}
                    >
                      <b>
                        {x.ranura} · {rango(x.inicio, x.fin)}
                      </b>
                      <span className="num">{x.dias} días efectivos</span>
                      <em>{texto}</em>
                    </div>
                  );
                })
              ) : (
                <p className="og-tip">Sin periodos registrados en este año.</p>
              )}
            </div>
            {f.solicitudes.length > 0 && (
              <div className="dw-co">
                <span className="lb">Solicitudes</span>
                {f.solicitudes.map((s) => (
                  <Link
                    key={s.id}
                    className="vp-req"
                    to={`/vacaciones/solicitudes?folio=${s.folio}`}
                  >
                    <b className="num">{s.folio}</b>
                    <span>
                      {ranuraDe(s.periodo)} → {rango(s.inicio, s.fin)}
                    </span>
                    <span className={`ve ${s.estado}`}>
                      {ESTADO_SOLICITUD[s.estado]}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <div className="dw-f">
            <Link className="pill-btn lg go" to={enCalendario}>
              Ver en el calendario
            </Link>
          </div>
        </aside>
      </div>
    </Capa>
  );
}
