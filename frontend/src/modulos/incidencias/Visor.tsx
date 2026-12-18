import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { Capa } from "../../componentes/Capa";
import { useDialogo } from "../../componentes/useDialogo";
import { crearPdf, renglones } from "../../utilidades/pdf";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { iniciales, nombreCompleto } from "../colaboradores/reglas";
import type { Colaborador } from "../colaboradores/tipos";
import { fechaLarga, habiles, rango } from "../vacaciones/reglas";
import { cuando, cuerpo, diasNaturales, listaDias, tamaño } from "./reglas";
import { TIPO, type AvisoCruce, type Incidencia } from "./tipos";
import type { DatosModulo } from "./useIncidencias";

const direccion = (id: string) => DIRECCIONES.find((d) => d.id === id);
const MARCAS = [92, 78, 88, 64, 90, 72, 40];

/** Renglones del detalle: los mismos en la hoja y en el panel lateral. */
function detalle(r: Incidencia, nHabiles: number) {
  const T = TIPO[r.tipo];
  return [
    [T.etiquetaSubtipo, r.subtipo],
    [
      T.etiquetaFecha,
      T.rango ? rango(r.inicio, r.fin, true) : fechaLarga(r.inicio),
    ],
    ...(T.rango
      ? [
          [
            "Duración",
            `${diasNaturales(r.inicio, r.fin)} días naturales · ${nHabiles} hábiles`,
          ],
        ]
      : []),
    ...(T.etiquetaTexto ? [[T.etiquetaTexto, r.texto]] : []),
    ["Referencia documental", r.referencia],
    ["Fecha de registro", fechaLarga(r.registro)],
  ] as [string, string][];
}

export function descargarPdf(r: Incidencia, p: Colaborador) {
  const T = TIPO[r.tipo];
  const d = direccion(p.direccion);
  const blob = crearPdf([
    [16, "COORDINACION GENERAL DE OPERACION FERROVIARIA DE PASAJEROS"],
    [10, "Documento de prueba generado por el sistema - sin validez oficial"],
    [0, ""],
    [20, T.nombre.toUpperCase()],
    [12, `Folio: ${r.folio}`],
    [12, `Fecha de registro: ${fechaLarga(r.registro)}`],
    [0, ""],
    [12, `Colaborador: ${nombreCompleto(p)}  (N.o ${p.numero})`],
    [
      12,
      `Direccion: ${d?.corto ?? ""}   Sede: ${p.sede}   Denominacion: ${p.denominacion}`,
    ],
    [0, ""],
    [12, `${T.etiquetaSubtipo}: ${r.subtipo}`],
    [
      12,
      `${T.etiquetaFecha}: ${T.rango ? rango(r.inicio, r.fin, true) : fechaLarga(r.inicio)}`,
    ],
    ...(r.texto ? [[12, `${T.etiquetaTexto}: ${r.texto}`] as const] : []),
    [12, `Referencia documental: ${r.referencia}`],
    [0, ""],
    [12, `${T.etiquetaObservaciones}:`],
    ...renglones(r.observaciones).map((l) => [11, l] as const),
    [0, ""],
    [0, ""],
    [
      11,
      "______________________________          ______________________________",
    ],
    [11, "Elaboro                                  Vo. Bo. Coordinacion CGOFP"],
  ]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = r.pdf.nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

interface Props {
  readonly id: string;
  /** Registros que se recorren con ← →, en orden. */
  readonly lista: readonly Incidencia[];
  readonly contexto: string;
  readonly datos: DatosModulo;
  readonly alCambiar: (id: string) => void;
  readonly alCerrar: () => void;
  readonly alDescargar: (r: Incidencia) => void;
}

export function Visor({
  id,
  lista,
  contexto,
  datos,
  alCambiar,
  alCerrar,
  alDescargar,
}: Props) {
  const caja = useRef<HTMLDivElement>(null);
  useDialogo(caja, alCerrar);
  const [pagina, setPagina] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [pestaña, setPestaña] = useState<"det" | "his">("det");
  const r = datos.incidencias.find((x) => x.id === id);
  const i = lista.findIndex((x) => x.id === id);
  const ir = (d: number) => {
    const sig = lista[i + d];
    if (i >= 0 && sig) alCambiar(sig.id);
  };
  useEffect(() => setPagina(1), [id]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft")
        ir(e.key === "ArrowRight" ? 1 : -1);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  });
  if (!r) return null;
  const p = datos.personas.get(r.colaborador);
  if (!p) return null;
  const T = TIPO[r.tipo];
  const d = direccion(p.direccion);
  const filas = detalle(r, habiles(r.inicio, r.fin, datos.inhabiles));
  const aviso: AvisoCruce | undefined = datos.avisos.find(
    (a) => a.incidencia === r.id,
  );
  const historial = datos.incidencias
    .filter((x) => x.colaborador === r.colaborador)
    .sort((a, b) => b.inicio.localeCompare(a.inicio));
  const paginas = r.pdf.paginas;
  const hoja = Math.min(pagina, paginas);
  const ver = { "--c": T.color, "--t": T.tinte } as CSSProperties;

  return (
    <Capa>
      <div className="inc">
        <div className="ov dark" aria-hidden="true" onClick={alCerrar} />
        <div className="vw-wrap">
          <div
            className="vw"
            role="dialog"
            aria-modal="true"
            aria-label={`Documento ${r.folio}`}
            style={ver}
            ref={caja}
          >
            <div className="vw-st">
              <div className="vw-tb">
                <span className="vw-file">
                  <span className="pdf-ic">
                    <i />
                    PDF
                  </span>
                  <span>
                    <b>{r.pdf.nombre}</b>
                    <small>
                      {tamaño(r.pdf.kb)} · {paginas}{" "}
                      {paginas === 1 ? "hoja" : "hojas"}
                    </small>
                  </span>
                </span>
                <div className="vw-ctl">
                  <button
                    className="ic-b"
                    type="button"
                    aria-label="Hoja anterior"
                    aria-disabled={hoja <= 1}
                    onClick={() => setPagina(Math.max(1, hoja - 1))}
                  >
                    <ChevronLeft size={16} strokeWidth={2.4} />
                  </button>
                  <span className="num">
                    Hoja {hoja} de {paginas}
                  </span>
                  <button
                    className="ic-b"
                    type="button"
                    aria-label="Hoja siguiente"
                    aria-disabled={hoja >= paginas}
                    onClick={() => setPagina(Math.min(paginas, hoja + 1))}
                  >
                    <ChevronRight size={16} strokeWidth={2.4} />
                  </button>
                  <i className="sep" />
                  <button
                    className="ic-b"
                    type="button"
                    aria-label="Alejar"
                    onClick={() =>
                      setZoom((z) => Math.max(0.7, +(z - 0.15).toFixed(2)))
                    }
                  >
                    <Minus size={16} strokeWidth={2.4} />
                  </button>
                  <span className="num">{Math.round(zoom * 100)}%</span>
                  <button
                    className="ic-b"
                    type="button"
                    aria-label="Acercar"
                    onClick={() =>
                      setZoom((z) => Math.min(1.3, +(z + 0.15).toFixed(2)))
                    }
                  >
                    <Plus size={16} strokeWidth={2.4} />
                  </button>
                </div>
                <button
                  className="dl"
                  type="button"
                  onClick={() => alDescargar(r)}
                >
                  <Download size={16} strokeWidth={2.4} aria-hidden="true" />
                  Descargar PDF
                </button>
              </div>
              <div className="vw-canvas">
                <div className="pp-z" style={{ transform: `scale(${zoom})` }}>
                  <div className="pp" key={`${r.id}-${hoja}`}>
                    {hoja === 1 ? (
                      <>
                        <div className="pp-hd">
                          <svg
                            width="34"
                            height="22"
                            viewBox="0 0 44 30"
                            aria-hidden="true"
                          >
                            <circle cx="11" cy="15" r="10" fill="#3A3FD1" />
                            <circle
                              cx="22"
                              cy="15"
                              r="10"
                              fill="#0F7B62"
                              style={{ mixBlendMode: "multiply" }}
                            />
                            <circle
                              cx="33"
                              cy="15"
                              r="10"
                              fill="#C63D24"
                              style={{ mixBlendMode: "multiply" }}
                            />
                          </svg>
                          <span>
                            Coordinación General de Operación
                            <br />
                            Ferroviaria de Pasajeros
                          </span>
                          <em>{r.folio}</em>
                        </div>
                        <span className="pp-tt">{T.nombre.toUpperCase()}</span>
                        <span className="pp-pl">
                          {p.sede}, a {fechaLarga(r.registro)}
                        </span>
                        <div className="pp-to">
                          <b>C. {nombreCompleto(p)}</b>
                          <span>
                            N.º {p.numero} · {p.denominacion} · Sede {p.sede}
                          </span>
                          <span>{d?.nombre}</span>
                        </div>
                        <p className="pp-bd">{cuerpo(r, p, d?.nombre ?? "")}</p>
                        <div className="pp-tb">
                          {filas.map(([k, v]) => (
                            <span key={k}>
                              <small>{k}</small>
                              {v}
                            </span>
                          ))}
                        </div>
                        <div className="pp-sg">
                          <span>Elaboró</span>
                          <span>Vo. Bo. Coordinación CGOFP</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="pp-tt sm">Anexo</span>
                        {[0, 1].map((b) => (
                          <div key={b} className="pp-ax">
                            {MARCAS.map((_, k) => (
                              <i
                                key={k}
                                style={{ width: `${MARCAS[(k + hoja) % 7]}%` }}
                              />
                            ))}
                          </div>
                        ))}
                        <div className="pp-stamp" aria-hidden="true">
                          COPIA
                          <br />
                          CONTROLADA
                        </div>
                      </>
                    )}
                    <span className="pp-ft">
                      Hoja {hoja} de {paginas} · {r.folio}
                    </span>
                  </div>
                </div>
              </div>
              <div className="vw-nav">
                <button
                  className="pill-btn ghost dk"
                  type="button"
                  aria-disabled={i <= 0}
                  onClick={() => ir(-1)}
                >
                  ← Anterior
                </button>
                <span>
                  Registro {i + 1} de {lista.length} {contexto} · usa ← →
                </span>
                <button
                  className="pill-btn ghost dk"
                  type="button"
                  aria-disabled={i < 0 || i >= lista.length - 1}
                  onClick={() => ir(1)}
                >
                  Siguiente →
                </button>
              </div>
            </div>
            <div className="vw-sd">
              <div className="xp-h">
                <span className="tp lg">
                  <i>{T.sigla}</i>
                  {T.nombre}
                </span>
                <button
                  className="x-btn"
                  type="button"
                  aria-label="Cerrar visor"
                  onClick={alCerrar}
                >
                  <X size={16} strokeWidth={2.4} />
                </button>
              </div>
              <span className="vw-fo disp">{r.folio}</span>
              <div className="vw-who">
                <span className="av">{iniciales(p)}</span>
                <span>
                  <b>{nombreCompleto(p)}</b>
                  <small>
                    N.º {p.numero} · {d?.corto} · {p.sede} · {p.denominacion}
                  </small>
                </span>
              </div>
              <div className="c-seg vw-tabs" role="tablist">
                <button
                  className={pestaña === "det" ? "on" : ""}
                  type="button"
                  role="tab"
                  aria-selected={pestaña === "det"}
                  onClick={() => setPestaña("det")}
                >
                  Detalle
                </button>
                <button
                  className={pestaña === "his" ? "on" : ""}
                  type="button"
                  role="tab"
                  aria-selected={pestaña === "his"}
                  onClick={() => setPestaña("his")}
                >
                  Historial · {historial.length}
                </button>
              </div>
              {pestaña === "det" ? (
                <>
                  <dl className="vw-dl">
                    {filas.map(([k, v]) => (
                      <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="vw-obs">
                    <span className="lb">{T.etiquetaObservaciones}</span>
                    <p>{r.observaciones}</p>
                  </div>
                  {aviso && (
                    <div className="cx sm">
                      <span className="cx-ic" aria-hidden="true">
                        <AlertCircle size={18} strokeWidth={2.4} />
                      </span>
                      <div>
                        <b>Cruce con vacaciones</b>
                        <p>
                          {aviso.dias.length}{" "}
                          {aviso.dias.length === 1
                            ? "día hábil"
                            : "días hábiles"}{" "}
                          ({listaDias(aviso.dias)}){" "}
                          {aviso.dias.length === 1 ? "cae" : "caen"} en
                          vacaciones programadas.
                        </p>
                        <small>
                          {aviso.estado === "env"
                            ? "Aviso enviado · pendiente de reprogramar"
                            : "Reprogramación solicitada"}
                        </small>
                        <Link
                          className="lnk"
                          to={`/incidencias/avisos?aviso=${aviso.id}`}
                          onClick={alCerrar}
                        >
                          Ver aviso →
                        </Link>
                      </div>
                    </div>
                  )}
                  <div className="vw-ok">
                    <Check size={16} strokeWidth={2.6} aria-hidden="true" />
                    <span>
                      <b>PDF adjunto verificado</b>
                      <small>
                        {r.pdf.nombre} · {tamaño(r.pdf.kb)}
                      </small>
                    </span>
                  </div>
                </>
              ) : (
                <div className="vw-hi">
                  {historial.map((h) => (
                    <button
                      key={h.id}
                      className={`vw-h${h.id === r.id ? " on" : ""}`}
                      type="button"
                      aria-current={h.id === r.id}
                      onClick={() => alCambiar(h.id)}
                      style={{ "--c": TIPO[h.tipo].color } as CSSProperties}
                    >
                      <i />
                      <span>
                        <b>{TIPO[h.tipo].nombre}</b>
                        <small>
                          {cuando(h)} · {h.folio}
                        </small>
                      </span>
                      <span className="pdf-ic sm">
                        <i />
                        PDF
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                className="pill-btn lg vw-dl2"
                type="button"
                onClick={() => alDescargar(r)}
              >
                Descargar PDF
              </button>
            </div>
          </div>
        </div>
      </div>
    </Capa>
  );
}
