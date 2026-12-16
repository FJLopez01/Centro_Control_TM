import { useRef, useState } from "react";
import { Capa } from "../../../componentes/Capa";
import { useDialogo } from "../../../componentes/useDialogo";
import { etiquetaSemestre, rango } from "../reglas";
import type { Responsable, Revision } from "../reglasSolicitudes";
import type { SolicitudCambio } from "../tipos";
import type { Accion } from "./PanelRevision";

interface Props {
  readonly accion: Accion;
  readonly solicitud: SolicitudCambio;
  readonly nombre: string;
  readonly ranura: string;
  readonly revision: Revision;
  readonly director: Responsable;
  readonly coordinacion: Responsable;
  readonly alCancelar: () => void;
  /** Rechaza con el error del servicio para mostrarlo sin cerrar. */
  readonly alConfirmar: (motivo: string) => Promise<void>;
}

/** Confirmación de un paso de la ruta: aprobar (Director), rechazar o firmar (Coordinación). */
export function ConfirmarAccion({
  accion,
  solicitud: s,
  nombre,
  ranura,
  revision: r,
  director,
  coordinacion,
  alCancelar,
  alConfirmar,
}: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const [visto, setVisto] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [intento, setIntento] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const cancelar = () => !guardando && alCancelar();
  useDialogo(caja, cancelar);

  const pideVisto = accion !== "rec" && r.alertas.length > 0;
  const faltaVisto = pideVisto && intento > 0 && !visto;
  const faltaMotivo =
    accion === "rec" && intento > 0 && motivo.trim().length < 10;
  const slot = ranura.toLowerCase();
  const nuevo = rango(s.inicio, s.fin, true);
  const [titulo, boton, texto, estilo] = {
    apr: [
      "Aprobar cambio · paso 1 de 2",
      "Aprobar",
      `Como ${director.cargo} autorizas que el ${slot} de ${nombre} pase al ${nuevo}. Quedará pendiente de firma de ${coordinacion.nombre}; el calendario y el saldo no cambian hasta la firma.`,
      "go",
    ],
    rec: [
      "Rechazar cambio",
      "Rechazar",
      `La solicitud pasará a Rechazadas y ${nombre} conservará su ${slot} del ${rango(s.original.inicio, s.original.fin, true)}.`,
      "red",
    ],
    fir: [
      "Firmar cambio · paso 2 de 2",
      "Firmar y aplicar",
      `Con tu firma, el ${slot} de ${nombre} se mueve al ${nuevo} (${r.dias} días efectivos) y su saldo del ${etiquetaSemestre(r.semestre)} queda en ${r.despues} días.`,
      "ink",
    ],
  }[accion];

  async function confirmar() {
    if (guardando) return;
    if (
      (accion === "rec" && motivo.trim().length < 10) ||
      (pideVisto && !visto)
    ) {
      setIntento((n) => n + 1);
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await alConfirmar(motivo.trim());
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
      setGuardando(false);
    }
  }

  return (
    <Capa>
      <div className="vac">
        <div
          className="ov dark"
          style={{ zIndex: 46 }}
          aria-hidden="true"
          onClick={cancelar}
        />
        <div className="md-wrap" style={{ zIndex: 47 }}>
          <div
            className={`cfm ${accion}${intento ? ` shk${(intento % 2) + 1}` : ""}`}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="rc-t"
            ref={caja}
          >
            <span className="cfm-ic" aria-hidden="true" />
            <small className="num">
              {s.folio} · {nombre}
            </small>
            <h2 id="rc-t" className="disp">
              {titulo}
            </h2>
            <b className="cfm-per">{nuevo}</b>
            <p>{texto}</p>
            {pideVisto && (
              <>
                <ul className="cfm-al">
                  {r.alertas.map((x) => (
                    <li key={x.titulo} className={x.grave ? "crit" : "warn"}>
                      {x.titulo}
                    </li>
                  ))}
                </ul>
                <button
                  className={`ck${visto ? " on" : ""}${faltaVisto ? " err" : ""}`}
                  type="button"
                  role="checkbox"
                  aria-checked={visto}
                  onClick={() => setVisto((v) => !v)}
                >
                  <i aria-hidden="true" />
                  {r.critica
                    ? `Revisé las alertas críticas y ${accion === "fir" ? "firmo" : "apruebo"} de todos modos`
                    : `Revisé las alertas y ${accion === "fir" ? "firmo el cambio" : "apruebo la solicitud"}`}
                </button>
                {faltaVisto && (
                  <span className="fe" role="alert">
                    Confirma que revisaste las alertas para continuar.
                  </span>
                )}
              </>
            )}
            {accion === "rec" && (
              <div className={`fl${faltaMotivo ? " err" : ""}`}>
                <label htmlFor="rc-m">
                  Motivo del rechazo<em>*</em>
                </label>
                <textarea
                  id="rc-m"
                  className="in ta"
                  rows={3}
                  placeholder="Se le comunicará al colaborador"
                  value={motivo}
                  maxLength={240}
                  onChange={(e) => setMotivo(e.target.value)}
                />
                <span className="cnt">{motivo.length}/240</span>
                {faltaMotivo && (
                  <span className="fe" role="alert">
                    Escribe un motivo de al menos 10 caracteres.
                  </span>
                )}
              </div>
            )}
            {error && (
              <span className="fe" role="alert">
                {error}
              </span>
            )}
            <div className="cfm-f">
              <button
                className="pill-btn ghost lg"
                type="button"
                onClick={cancelar}
              >
                Cancelar
              </button>
              <button
                className={`pill-btn lg ${estilo}`}
                type="button"
                aria-busy={guardando}
                onClick={confirmar}
              >
                {guardando && <span className="og-spin" aria-hidden="true" />}
                {guardando ? "Guardando…" : boton}
              </button>
            </div>
          </div>
        </div>
      </div>
    </Capa>
  );
}
