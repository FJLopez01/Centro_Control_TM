import { useRef, useState } from "react";
import { X } from "lucide-react";
import { Capa } from "../../../componentes/Capa";
import { useDialogo } from "../../../componentes/useDialogo";
import { useMenosMovimiento } from "../../../utilidades/movimiento";
import { DIRECCIONES } from "../../colaboradores/catalogos";
import {
  iniciales,
  nombreCompleto,
  normalizar,
} from "../../colaboradores/reglas";
import { colorDe } from "../calendario/VistasCalendario";
import { fechaMedia, rango, tramo } from "../reglas";
import { enCurso, revisar, titular } from "../reglasSolicitudes";
import { CANALES, type CanalSolicitud, type NuevaSolicitud } from "../tipos";
import type { DatosVacaciones } from "../usePrograma";

interface Props {
  readonly datos: DatosVacaciones;
  readonly hoy: string;
  /** Quién registra (la sesión) y su cargo. */
  readonly registro: string;
  readonly alCerrar: () => void;
  readonly alRegistrar: (n: NuevaSolicitud) => Promise<void>;
}

/** Registro interno de una solicitud que el colaborador entregó por escrito, por correo o en ventanilla. */
export function RegistroSolicitud({
  datos,
  hoy,
  registro,
  alCerrar,
  alRegistrar,
}: Props) {
  const panel = useRef<HTMLElement>(null);
  const reducido = useMenosMovimiento();
  const [q, setQ] = useState("");
  const [pid, setPid] = useState("");
  const [eid, setEid] = useState("");
  const [ini, setIni] = useState("");
  const [motivo, setMotivo] = useState("");
  const [canal, setCanal] = useState<CanalSolicitud>(CANALES[0]!);
  const [recibida, setRecibida] = useState(hoy);
  const [intento, setIntento] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [preguntar, setPreguntar] = useState(false);

  const sucio = !!(pid || q.trim() || motivo.trim() || ini);
  const cerrar = () => {
    if (guardando) return;
    if (sucio) setPreguntar(true);
    else alCerrar();
  };
  useDialogo(panel, () => !preguntar && cerrar());

  const p = pid ? datos.personas.get(pid) : undefined;
  const termino = normalizar(q.trim());
  const coincidencias = termino
    ? datos.plantilla
        .filter((x) =>
          termino
            .split(/\s+/)
            .every((w) =>
              normalizar(`${nombreCompleto(x)} ${x.numero}`).includes(w),
            ),
        )
        .slice(0, 6)
    : [];
  const ocupados = new Map(
    datos.programa.solicitudes.filter(enCurso).map((s) => [s.periodo, s.folio]),
  );
  const opciones = p
    ? datos.periodos
        .filter((e) => e.colaborador === p.id && e.inicio > hoy)
        .sort((x, y) => x.a - y.a)
    : [];
  const e = opciones.find((x) => x.id === eid);
  const fechaValida = /^\d{4}-\d{2}-\d{2}$/.test(ini);
  const [nIni, nFin] =
    e && fechaValida ? tramo(ini, e.dias, datos.inhabiles) : ["", ""];
  const rev =
    e && nIni
      ? revisar(
          {
            id: "",
            colaborador: e.colaborador,
            periodo: e.id,
            inicio: nIni,
            fin: nFin,
            estado: "pend",
          },
          {
            ...datos,
            solicitudes: datos.programa.solicitudes,
            licencias: datos.programa.licencias,
          },
          hoy,
        )
      : null;
  const director = p ? titular(p.direccion, datos.plantilla) : null;

  const errores: Record<string, string> = {};
  if (!p) errores.pid = "Elige al colaborador.";
  else if (!e) errores.eid = "Elige el periodo que quiere cambiar.";
  if (e) {
    if (!ini) errores.ini = "Indica la nueva fecha de inicio.";
    else if (!nIni) errores.ini = "Fecha no válida.";
    else if (nIni <= hoy)
      errores.ini = "Las nuevas fechas deben ser posteriores a hoy.";
    else if (nIni === e.inicio)
      errores.ini = "Son las mismas fechas del periodo actual.";
  }
  if (motivo.trim().length < 10)
    errores.mot = "Escribe el motivo (al menos 10 caracteres).";
  if (!recibida) errores.frec = "Indica cuándo se recibió.";
  else if (recibida > hoy) errores.frec = "No puede ser posterior a hoy.";
  const ver = (k: string) => (intento ? errores[k] : undefined);

  async function guardar() {
    if (guardando) return;
    if (Object.keys(errores).length || !p || !e || !director) {
      setIntento((n) => n + 1);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await alRegistrar({
        colaborador: p.id,
        periodo: e.id,
        inicio: nIni,
        motivo,
        canal,
        fechaSolicitud: recibida,
        registro,
        turno: `turnada a ${director.nombre}`,
      });
    } catch (x) {
      setError(x instanceof Error ? x.message : "No se pudo registrar.");
      setGuardando(false);
    }
  }

  const paso = (hecho: boolean, actual: boolean) =>
    hecho ? "done" : actual ? "cur" : "off";
  const pie = !p
    ? "Paso 1 de 4 · elige al colaborador"
    : !e
      ? "Paso 2 de 4 · elige el periodo"
      : rev?.critica
        ? "Tiene alertas críticas: el Director las verá al revisar"
        : `Se turnará a ${director?.nombre} para su aprobación`;

  return (
    <Capa>
      <div className="vac">
        <div className="ov" onClick={cerrar} aria-hidden="true" />
        <aside
          className={`dw wide nr${intento ? ` shk${(intento % 2) + 1}` : ""}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby="nr-t"
          ref={panel}
        >
          <div className="rv-h">
            <div>
              <small>Registro interno · {registro}</small>
              <b className="disp" id="nr-t">
                Registrar solicitud de cambio
              </b>
            </div>
            <button
              className="x-btn"
              type="button"
              aria-label="Cerrar registro"
              onClick={cerrar}
            >
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="dw-b">
            <section className={`nr-sec ${paso(!!p, true)}`}>
              <span className="nr-n num" aria-hidden="true">
                1
              </span>
              <div className="nr-c">
                <span className="lb">
                  Colaborador<em>*</em>
                </span>
                {p ? (
                  <div className="nr-sel">
                    <span
                      className="og-av"
                      style={{ background: colorDe(p).col }}
                    >
                      {iniciales(p)}
                    </span>
                    <div>
                      <b>{nombreCompleto(p)}</b>
                      <small className="num">
                        N.º {p.numero} ·{" "}
                        {DIRECCIONES.find((d) => d.id === p.direccion)?.corto} ·{" "}
                        {p.sede} · aprueba: {director?.nombre}
                      </small>
                    </div>
                    <button
                      className="pill-btn ghost"
                      type="button"
                      onClick={() => (setPid(""), setEid(""), setIni(""))}
                    >
                      Cambiar
                    </button>
                  </div>
                ) : (
                  <>
                    <div className={`fl${ver("pid") ? " err" : ""}`}>
                      <input
                        className="in"
                        type="search"
                        placeholder="Nombre o N.º de empleado…"
                        aria-label="Buscar colaborador"
                        value={q}
                        onChange={(x) => setQ(x.target.value)}
                        data-autofoco
                      />
                    </div>
                    {coincidencias.length > 0 && (
                      <div
                        className="nr-res"
                        role="listbox"
                        aria-label="Coincidencias"
                      >
                        {coincidencias.map((x, i) => {
                          const d = DIRECCIONES.find(
                            (y) => y.id === x.direccion,
                          );
                          return (
                            <button
                              key={x.id}
                              className="nr-p"
                              type="button"
                              role="option"
                              aria-selected={false}
                              style={{
                                animationDelay: `${reducido ? 0 : i * 0.03}s`,
                              }}
                              onClick={() => (
                                setPid(x.id),
                                setQ(""),
                                setEid(""),
                                setIni("")
                              )}
                            >
                              <span
                                className="og-av"
                                style={{ background: colorDe(x).col }}
                              >
                                {iniciales(x)}
                              </span>
                              <span>
                                <b>{nombreCompleto(x)}</b>
                                <small className="num">
                                  N.º {x.numero} · {d?.numero} · {d?.corto} ·{" "}
                                  {x.sede}
                                </small>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {termino && !coincidencias.length && (
                      <p className="og-tip">Nadie coincide con esa búsqueda.</p>
                    )}
                    {ver("pid") && (
                      <span className="fe" role="alert">
                        {errores.pid}
                      </span>
                    )}
                  </>
                )}
              </div>
            </section>

            {p && (
              <section className={`nr-sec ${paso(!!e, true)}`}>
                <span className="nr-n num" aria-hidden="true">
                  2
                </span>
                <div className="nr-c">
                  <span className="lb">
                    Periodo que quiere cambiar<em>*</em>
                  </span>
                  {opciones.length ? (
                    <div
                      className={`nr-ops${ver("eid") ? " err" : ""}`}
                      role="radiogroup"
                      aria-label="Periodo a modificar"
                    >
                      {opciones.map((o) => {
                        const folio = ocupados.get(o.id);
                        const on = eid === o.id;
                        return (
                          <button
                            key={o.id}
                            className={`nr-o${on ? " on" : ""}${o.licencia ? " lic" : ""}${folio ? " dis" : ""}`}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            aria-disabled={!!folio}
                            onClick={() => !folio && (setEid(o.id), setIni(""))}
                          >
                            <b>{o.ranura}</b>
                            <span className="num">
                              {rango(o.inicio, o.fin)}
                            </span>
                            <small>
                              {o.dias} días efectivos
                              {o.licencia ? " · reprogramar por licencia" : ""}
                              {folio ? ` · ya tiene ${folio}` : ""}
                            </small>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="og-tip">
                      No tiene periodos futuros programados que se puedan
                      cambiar.
                    </p>
                  )}
                  {ver("eid") && (
                    <span className="fe" role="alert">
                      {errores.eid}
                    </span>
                  )}
                </div>
              </section>
            )}

            {e && (
              <>
                <section
                  className={`nr-sec ${paso(!!nIni && !errores.ini, true)}`}
                >
                  <span className="nr-n num" aria-hidden="true">
                    3
                  </span>
                  <div className="nr-c">
                    <div className={`fl${ver("ini") ? " err" : ""}`}>
                      <label htmlFor="nr-ini">
                        Nuevo inicio del {e.ranura}
                        <em>*</em>
                      </label>
                      <input
                        id="nr-ini"
                        className="in"
                        type="date"
                        value={ini}
                        onChange={(x) => setIni(x.target.value)}
                      />
                      {ver("ini") && (
                        <span className="fe" role="alert">
                          {errores.ini}
                        </span>
                      )}
                    </div>
                    {rev && (
                      <div className="nr-sum">
                        <span className="lb">Nuevas fechas</span>
                        <b className="disp">{rango(nIni, nFin, true)}</b>
                        <small>
                          {rev.dias} días efectivos · conserva el tamaño del{" "}
                          {e.ranura.toLowerCase()} · sustituye{" "}
                          {rango(e.inicio, e.fin)}
                        </small>
                        {nIni !== ini && (
                          <small className="nr-mv">
                            El {fechaMedia(ini)} no es día hábil: el periodo
                            inicia el {fechaMedia(nIni)}.
                          </small>
                        )}
                      </div>
                    )}
                    {rev &&
                      (rev.alertas.length ? (
                        rev.alertas.map((x, i) => (
                          <div
                            key={x.titulo}
                            className={`alc ${x.grave ? "crit" : "warn"}`}
                            style={{
                              animationDelay: `${reducido ? 0 : i * 0.06}s`,
                            }}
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
                              Dentro de su semestre, con saldo y sin licencias
                              ni traslapes.
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>
                </section>
                <section
                  className={`nr-sec ${paso(motivo.trim().length >= 10, true)}`}
                >
                  <span className="nr-n num" aria-hidden="true">
                    4
                  </span>
                  <div className="nr-c">
                    <div className={`fl${ver("mot") ? " err" : ""}`}>
                      <label htmlFor="nr-mot">
                        Motivo del colaborador<em>*</em>
                      </label>
                      <textarea
                        id="nr-mot"
                        className="in ta"
                        rows={3}
                        placeholder="Tal como lo indica en su escrito o correo"
                        value={motivo}
                        onChange={(x) => setMotivo(x.target.value)}
                      />
                      <span
                        className={`cnt${motivo.trim().length >= 10 ? " full" : ""}`}
                      >
                        {motivo.trim().length} / 10 mín.
                      </span>
                      {ver("mot") && (
                        <span className="fe" role="alert">
                          {errores.mot}
                        </span>
                      )}
                    </div>
                    <div className="nr-g2">
                      <div className="fl">
                        <span className="lb">Cómo se recibió</span>
                        <div
                          className="seg"
                          role="group"
                          aria-label="Medio de recepción"
                        >
                          {CANALES.map((c) => (
                            <button
                              key={c}
                              className={canal === c ? "on" : ""}
                              type="button"
                              aria-pressed={canal === c}
                              onClick={() => setCanal(c)}
                            >
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className={`fl${ver("frec") ? " err" : ""}`}>
                        <label htmlFor="nr-frec">
                          Fecha de recepción<em>*</em>
                        </label>
                        <input
                          id="nr-frec"
                          className="in"
                          type="date"
                          max={hoy}
                          value={recibida}
                          onChange={(x) => setRecibida(x.target.value)}
                        />
                        {ver("frec") && (
                          <span className="fe" role="alert">
                            {errores.frec}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </section>
              </>
            )}
            {error && (
              <span className="fe" role="alert">
                {error}
              </span>
            )}
          </div>
          <div className="dw-f">
            <span className={`nr-foot${rev?.critica ? " crit" : ""}`}>
              {pie}
            </span>
            <span style={{ flex: 1 }} />
            <button
              className="pill-btn ghost lg"
              type="button"
              onClick={cerrar}
            >
              Cancelar
            </button>
            <button
              className="pill-btn lg go"
              type="button"
              aria-busy={guardando}
              onClick={guardar}
            >
              {guardando && <span className="og-spin" aria-hidden="true" />}
              {guardando ? "Registrando…" : "Registrar y turnar"}
            </button>
          </div>
        </aside>
        {preguntar && (
          <Descartar
            alSeguir={() => setPreguntar(false)}
            alDescartar={alCerrar}
          />
        )}
      </div>
    </Capa>
  );
}

function Descartar({
  alSeguir,
  alDescartar,
}: {
  alSeguir: () => void;
  alDescartar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  useDialogo(caja, alSeguir);
  return (
    <>
      <div
        className="ov dark"
        style={{ zIndex: 46 }}
        aria-hidden="true"
        onClick={alSeguir}
      />
      <div className="md-wrap" style={{ zIndex: 47 }}>
        <div
          className="cfm rec"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="nra-t"
          ref={caja}
        >
          <span className="cfm-ic" aria-hidden="true" />
          <h2 id="nra-t" className="disp">
            ¿Descartar esta solicitud?
          </h2>
          <p>
            Se perderán los datos capturados. La solicitud no se registrará ni
            llegará al Director.
          </p>
          <div className="cfm-f">
            <button
              className="pill-btn ghost lg"
              type="button"
              onClick={alSeguir}
            >
              Seguir capturando
            </button>
            <button
              className="pill-btn lg red"
              type="button"
              onClick={alDescartar}
            >
              Descartar solicitud
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
