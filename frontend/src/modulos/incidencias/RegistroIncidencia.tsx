import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type DragEvent,
} from "react";
import { useNavigate } from "react-router";
import { Check, CircleAlert, MessageSquare, Search, X } from "lucide-react";
import { Capa } from "../../componentes/Capa";
import { useDialogo } from "../../componentes/useDialogo";
import { useServicios } from "../../servicios/ServiciosContexto";
import { DIRECCIONES } from "../colaboradores/catalogos";
import {
  hoyIso,
  iniciales,
  nombreCompleto,
  normalizar,
} from "../colaboradores/reglas";
import {
  fechaLarga,
  habiles,
  plantillaVacaciones,
  rango,
} from "../vacaciones/reglas";
import { ICONO } from "./Bitacora";
import { Franja } from "./Franja";
import {
  cruces,
  diasNaturales,
  franja,
  listaDias,
  mensajeAviso,
  tamaño,
} from "./reglas";
import {
  TIPO,
  TIPOS,
  type AvisoCruce,
  type Incidencia,
  type PdfAdjunto,
  type TipoIncidencia,
} from "./tipos";
import type { DatosModulo } from "./useIncidencias";

interface Props {
  readonly datos: DatosModulo;
  /** Colaborador ya elegido (desde su expediente): el registro empieza en el paso 2. */
  readonly colaborador?: string | undefined;
  readonly alCerrar: () => void;
  /** Se llama al guardar, para que la sección vuelva a leer la bitácora. */
  readonly alGuardar: () => void;
}

const LIMITE_KB = 10 * 1024;
const ROJO = "#C63D24";
const FOLIO: Record<TipoIncidencia, [string, (año: string) => string]> = {
  avi: ["Folio del aviso", (a) => `AVI-${a}-0000`],
  ofc: ["Número de oficio", (a) => `CGOFP/DGRT/OC-000/${a}`],
  lor: ["Folio de la licencia", (a) => `LO-${a}-000`],
  lmd: ["Folio de incapacidad", (a) => `LM-${a}-0000`],
  amo: ["Número de oficio", (a) => `CGOFP/AM-000/${a}`],
  act: ["Número de acta", (a) => `ACTA-ADM-000/${a}`],
};
const PASOS = ["Colaborador", "Incidencia", "Documento PDF"] as const;
// FileReader en lugar de Blob.text(): también existe en el entorno de pruebas.
const leerTexto = (f: Blob) =>
  new Promise<string>((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsText(f);
  });
const esFecha = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f);

interface Campos {
  folio: string;
  registro: string;
  inicio: string;
  fin: string;
  subtipo: string;
  texto: string;
  observaciones: string;
  referencia: string;
}
type Errores = Partial<Record<keyof Campos | "pid" | "tipo" | "pdf", string>>;
interface Archivo extends PdfAdjunto {
  readonly url: string;
}

/** «Registrar otra» vuelve a montar el formulario desde cero. */
export function RegistroIncidencia(props: Props) {
  const [vez, setVez] = useState(0);
  return (
    <Formulario
      key={vez}
      {...props}
      colaborador={vez ? undefined : props.colaborador}
      alOtra={() => setVez((n) => n + 1)}
    />
  );
}

function Formulario({
  datos,
  colaborador,
  alCerrar,
  alGuardar,
  alOtra,
}: Props & { alOtra: () => void }) {
  const { incidencias: servicio } = useServicios();
  const navegar = useNavigate();
  const hoy = hoyIso(new Date());
  const [paso, setPaso] = useState(colaborador ? 2 : 1);
  const [busqueda, setBusqueda] = useState("");
  const [pid, setPid] = useState(colaborador ?? "");
  const [tipo, setTipo] = useState<TipoIncidencia | null>(null);
  const [c, setC] = useState<Campos>({
    folio: "",
    registro: hoy,
    inicio: "",
    fin: "",
    subtipo: "",
    texto: "",
    observaciones: "",
    referencia: "",
  });
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [errorArchivo, setErrorArchivo] = useState("");
  const [arrastre, setArrastre] = useState(false);
  const [errores, setErrores] = useState<Errores>({});
  const [sacudidas, setSacudidas] = useState(0);
  const [confirmar, setConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorServidor, setErrorServidor] = useState("");
  const [hecho, setHecho] = useState<{
    incidencia: Incidencia;
    avisos: readonly AvisoCruce[];
  } | null>(null);
  const dialogo = useRef<HTMLDivElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const seguir = useRef<HTMLButtonElement>(null);

  const T = tipo ? TIPO[tipo] : null;
  const p = pid ? datos.personas.get(pid) : undefined;
  const año = hoy.slice(0, 4);
  const sucio =
    !hecho &&
    !!(
      archivo ||
      tipo ||
      pid !== (colaborador ?? "") ||
      busqueda.trim() ||
      Object.entries(c).some(([k, v]) => k !== "registro" && v.trim())
    );

  function pedirCierre() {
    if (guardando) return;
    if (confirmar) return setConfirmar(false);
    if (sucio) return setConfirmar(true);
    alCerrar();
  }
  useDialogo(dialogo, pedirCierre);

  useEffect(() => {
    if (cuerpo.current) cuerpo.current.scrollTop = 0;
    cuerpo.current
      ?.querySelector<HTMLElement>("input, button")
      ?.focus({ preventScroll: true });
  }, [paso]);
  useEffect(() => {
    if (confirmar) seguir.current?.focus();
  }, [confirmar]);
  // El enlace «Abrir para revisar» usa un objectURL; se libera al reemplazar o cerrar.
  useEffect(
    () => () => {
      if (archivo) URL.revokeObjectURL(archivo.url);
    },
    [archivo],
  );

  function validar(n: number): Errores {
    const e: Errores = {};
    if (n === 1 && !p)
      e.pid = "Elige al colaborador al que corresponde la incidencia.";
    if (n === 2) {
      if (!T) e.tipo = "Elige el tipo de incidencia.";
      else {
        if (c.folio.trim().length < 4)
          e.folio = `Escribe el ${FOLIO[T.id][0].toLowerCase()}.`;
        if (!esFecha(c.registro)) e.registro = "Indica la fecha de registro.";
        else if (c.registro > hoy)
          e.registro = "La fecha de registro no puede ser posterior a hoy.";
        if (!esFecha(c.inicio))
          e.inicio = T.rango
            ? "Indica la fecha de inicio."
            : "Indica la fecha.";
        if (T.rango) {
          if (!esFecha(c.fin)) e.fin = "Indica la fecha de término.";
          else if (esFecha(c.inicio) && c.fin < c.inicio)
            e.fin = "El término no puede ser anterior al inicio.";
        }
        if (!c.subtipo) e.subtipo = "Elige una opción.";
        if (T.etiquetaTexto && c.texto.trim().length < 3)
          e.texto = "Completa este dato.";
        if (c.observaciones.trim().length < 10)
          e.observaciones = "Escribe al menos 10 caracteres.";
      }
    }
    if (n === 3 && !archivo)
      e.pdf = "Adjunta el documento .PDF de la incidencia.";
    return e;
  }

  function quitarError(k: keyof Errores) {
    setErrores(({ [k]: _, ...resto }) => resto);
  }
  function cambiar(k: keyof Campos, v: string) {
    setC((x) => ({ ...x, [k]: v }));
    quitarError(k);
    setErrorServidor("");
  }

  function avanzar() {
    const e = validar(paso);
    if (Object.keys(e).length) {
      setErrores(e);
      setSacudidas((n) => n + 1);
      return;
    }
    setErrores({});
    if (paso < 3) setPaso(paso + 1);
    else void guardar();
  }

  async function tomarArchivo(f: File) {
    setArrastre(false);
    const ext = f.name.includes(".") ? f.name.split(".").pop()! : "";
    const falla = (m: string) => {
      setErrorArchivo(m);
      setSacudidas((n) => n + 1);
    };
    if (ext.toLowerCase() !== "pdf" && f.type !== "application/pdf")
      return falla(
        `«${f.name}» es un archivo .${ext ? ext.toUpperCase() : "?"}. Solo se aceptan documentos en formato .PDF.`,
      );
    const kb = Math.max(1, Math.round(f.size / 1024));
    if (kb > LIMITE_KB)
      return falla(
        `«${f.name}» pesa ${tamaño(kb)}. El límite por documento es de 10 MB.`,
      );
    const texto = await leerTexto(f).catch(() => "");
    if (!texto.slice(0, 1024).includes("%PDF-"))
      return falla(`«${f.name}» no es un PDF válido o está dañado.`);
    // shortcut: cuenta las páginas declaradas; si el PDF las comprime en flujos de objetos se toma 1.
    const paginas = texto.match(/\/Type\s*\/Page(?![a-z])/g)?.length || 1;
    setErrorArchivo("");
    quitarError("pdf");
    setArchivo({
      nombre: f.name,
      kb,
      paginas,
      url: URL.createObjectURL(f),
    });
  }
  const soltar = (ev: DragEvent) => {
    ev.preventDefault();
    const f = ev.dataTransfer.files[0];
    if (f) void tomarArchivo(f);
    else setArrastre(false);
  };
  const elegir = (ev: ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (f) void tomarArchivo(f);
    ev.target.value = "";
  };

  async function guardar() {
    if (!T || !p || !archivo || guardando) return;
    setGuardando(true);
    try {
      const r = await servicio.registrar({
        tipo: T.id,
        colaborador: p.id,
        folio: c.folio,
        registro: c.registro,
        inicio: c.inicio,
        fin: T.rango ? c.fin : c.inicio,
        subtipo: c.subtipo,
        texto: c.texto,
        observaciones: c.observaciones,
        referencia: c.referencia,
        pdf: {
          nombre: archivo.nombre,
          kb: archivo.kb,
          paginas: archivo.paginas,
        },
      });
      setHecho(r);
      alGuardar();
    } catch (e) {
      setErrorServidor(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.",
      );
    } finally {
      setGuardando(false);
    }
  }

  // Paso 1
  const previas = (id: string) =>
    datos.incidencias.filter((r) => r.colaborador === id).length;
  const q = normalizar(busqueda.trim());
  const gente = plantillaVacaciones([...datos.personas.values()])
    .filter(
      (x) => !q || normalizar(`${nombreCompleto(x)} ${x.numero}`).includes(q),
    )
    .slice(0, 6);
  const corto = (id: string) =>
    DIRECCIONES.find((d) => d.id === id)?.corto ?? "";
  const vacaciones = p
    ? datos.periodos.filter((v) => v.colaborador === p.id && v.fin >= hoy)
    : [];

  // Paso 2
  const fechasOk =
    esFecha(c.inicio) && (!T?.rango || (esFecha(c.fin) && c.fin >= c.inicio));
  const finReal = T?.rango ? c.fin : c.inicio;
  const cx =
    tipo === "lmd" && p && fechasOk
      ? cruces(p.id, c.inicio, finReal, datos.periodos, datos.inhabiles)
      : [];
  const folioVista = (c.folio.trim() || FOLIO.lmd[1](año)).toUpperCase();

  const pasoOk = (i: number) =>
    i < paso || (i === 3 && !!archivo) ? " ok" : "";
  const n = Object.keys(errores).length;

  return (
    <Capa>
      <div className="inc">
        <div className="ov ov-x" aria-hidden="true" onClick={pedirCierre} />
        <div className="md-wrap">
          <div
            ref={dialogo}
            className="md fm"
            role="dialog"
            aria-modal="true"
            aria-label="Registrar incidencia"
            aria-hidden={confirmar || undefined}
            style={{ "--c": T?.color ?? ROJO } as CSSProperties}
          >
            <aside className="md-rail">
              <span className="xp-ey" style={{ color: "#FFB4A6" }}>
                Nueva incidencia
              </span>
              <h2 className="disp">{T?.nombre ?? "Nueva incidencia"}</h2>
              <ol className="md-steps">
                {PASOS.map((l, i) => {
                  const k = i + 1;
                  const d =
                    k === 1
                      ? p
                        ? `${p.nombre} ${p.apellidoPaterno}`
                        : "Por elegir"
                      : k === 2
                        ? (T?.nombre ?? "Tipo y datos")
                        : archivo
                          ? "Adjuntado"
                          : "Por adjuntar";
                  return (
                    <li key={l}>
                      <button
                        className={`sl${paso === k ? " cur" : ""}${hecho ? "" : pasoOk(k)}`}
                        type="button"
                        aria-current={paso === k ? "step" : undefined}
                        disabled={!!hecho || k >= paso}
                        onClick={() => {
                          setPaso(k);
                          setErrores({});
                        }}
                      >
                        <i className="num">{k}</i>
                        <span>
                          {l}
                          <small>{d}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              <div className="rail-pdf" aria-hidden="true">
                <span className="mini big">
                  <i />
                  <i />
                  <i />
                  <i />
                  <em>PDF</em>
                </span>
                <small>Todo registro se respalda con su documento .PDF</small>
              </div>
            </aside>

            <div className="md-main">
              <div className="md-top">
                <span className="og-tip">
                  {hecho ? "Registro guardado" : `Paso ${paso} de 3`}
                </span>
                <button
                  className="x-btn"
                  type="button"
                  aria-label="Cerrar"
                  onClick={pedirCierre}
                >
                  <X size={16} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </div>
              <div
                className="md-prog"
                role="progressbar"
                aria-label="Avance del registro"
                aria-valuemin={1}
                aria-valuemax={3}
                aria-valuenow={paso}
              >
                <i style={{ width: `${hecho ? 100 : (paso / 3) * 100}%` }} />
              </div>

              {hecho ? (
                <Hecho
                  hecho={hecho}
                  datos={datos}
                  alVer={(ruta) => {
                    alCerrar();
                    navegar(ruta);
                  }}
                  alOtra={alOtra}
                />
              ) : (
                <>
                  <div
                    ref={cuerpo}
                    key={paso}
                    className={`md-body${sacudidas ? (sacudidas % 2 ? " shk1" : " shk2") : ""}`}
                  >
                    {paso === 1 && (
                      <>
                        <h3 className="disp fm-t">¿A quién corresponde?</h3>
                        <label className="dx-q">
                          <Search
                            size={18}
                            strokeWidth={2.2}
                            color="#5E5A63"
                            aria-hidden="true"
                          />
                          <input
                            type="search"
                            placeholder="Nombre o N.º de empleado…"
                            aria-label="Buscar colaborador"
                            value={busqueda}
                            onChange={(e) => setBusqueda(e.target.value)}
                          />
                        </label>
                        <div
                          className={`pk${errores.pid ? " err" : ""}`}
                          role="listbox"
                          aria-label="Colaboradores"
                        >
                          {gente.map((x, i) => (
                            <button
                              key={x.id}
                              className={`pk-o${x.id === pid ? " on" : ""}`}
                              type="button"
                              role="option"
                              aria-selected={x.id === pid}
                              style={{ animationDelay: `${i * 0.03}s` }}
                              onClick={() => {
                                setPid(x.id);
                                quitarError("pid");
                              }}
                            >
                              <span className="av">{iniciales(x)}</span>
                              <span className="pk-m">
                                <b>{nombreCompleto(x)}</b>
                                <small>
                                  N.º {x.numero} · {corto(x.direccion)} ·{" "}
                                  {x.sede} · {x.denominacion}
                                </small>
                              </span>
                              <em>{previas(x.id)} prev.</em>
                              <span className="pk-ck" aria-hidden="true">
                                <Check size={12} strokeWidth={3.2} />
                              </span>
                            </button>
                          ))}
                          {!gente.length && (
                            <p className="og-tip" style={{ padding: 12 }}>
                              Nadie coincide con la búsqueda.
                            </p>
                          )}
                        </div>
                        {errores.pid && (
                          <span className="fe" role="alert">
                            {errores.pid}
                          </span>
                        )}
                        {p && (
                          <div className="pc">
                            <span className="av lg">{iniciales(p)}</span>
                            <div>
                              <b className="disp">{nombreCompleto(p)}</b>
                              <small>
                                N.º {p.numero} · {corto(p.direccion)} · {p.sede}{" "}
                                · {p.denominacion} · {previas(p.id)} incidencias
                                previas
                              </small>
                              {vacaciones.length > 0 && (
                                <span className="pc-v">
                                  <span className="lb">
                                    Vacaciones programadas
                                  </span>
                                  {vacaciones.map((v) => (
                                    <span key={v.id} className="vchip">
                                      <i />
                                      {rango(v.inicio, v.fin)}
                                      <small>{v.dias} días hábiles</small>
                                    </span>
                                  ))}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {paso === 2 && (
                      <>
                        <h3 className="disp fm-t">Tipo de incidencia</h3>
                        <div
                          className="ty"
                          role="radiogroup"
                          aria-label="Tipo de incidencia"
                        >
                          {TIPOS.map((t, i) => {
                            const Icono = ICONO[t.id];
                            return (
                              <button
                                key={t.id}
                                className={`ty-o${tipo === t.id ? " on" : tipo ? " dim" : ""}`}
                                type="button"
                                role="radio"
                                aria-checked={tipo === t.id}
                                style={
                                  {
                                    "--c": t.color,
                                    "--t": t.tinte,
                                    animationDelay: `${i * 0.04}s`,
                                  } as CSSProperties
                                }
                                onClick={() => {
                                  if (tipo !== t.id)
                                    setC((x) => ({
                                      ...x,
                                      subtipo: "",
                                      texto: "",
                                      fin: t.rango ? x.fin : "",
                                    }));
                                  setTipo(t.id);
                                  quitarError("tipo");
                                }}
                              >
                                <span className="ty-ic" aria-hidden="true">
                                  <Icono size={20} strokeWidth={2.1} />
                                </span>
                                <b>{t.nombre}</b>
                                <i aria-hidden="true">{t.sigla}</i>
                              </button>
                            );
                          })}
                        </div>
                        {errores.tipo && (
                          <span className="fe" role="alert">
                            {errores.tipo}
                          </span>
                        )}
                        {T && (
                          <div
                            className="fg fm-g"
                            style={{ "--c": T.color } as CSSProperties}
                          >
                            <Campo
                              id="f-fo"
                              etiqueta={FOLIO[T.id][0]}
                              error={errores.folio}
                            >
                              <input
                                id="f-fo"
                                className="in mono"
                                placeholder={FOLIO[T.id][1](año)}
                                value={c.folio}
                                aria-invalid={!!errores.folio}
                                onChange={(e) =>
                                  cambiar("folio", e.target.value)
                                }
                              />
                            </Campo>
                            <Campo
                              id="f-rg"
                              etiqueta="Fecha de registro"
                              error={errores.registro}
                            >
                              <input
                                id="f-rg"
                                className="in"
                                type="date"
                                max={hoy}
                                value={c.registro}
                                aria-invalid={!!errores.registro}
                                onChange={(e) =>
                                  cambiar("registro", e.target.value)
                                }
                              />
                            </Campo>
                            <Campo
                              id="f-in"
                              etiqueta={T.rango ? "Inicio" : T.etiquetaFecha}
                              error={errores.inicio}
                            >
                              <input
                                id="f-in"
                                className="in"
                                type="date"
                                value={c.inicio}
                                aria-invalid={!!errores.inicio}
                                onChange={(e) =>
                                  cambiar("inicio", e.target.value)
                                }
                              />
                            </Campo>
                            {T.rango && (
                              <Campo
                                id="f-fi"
                                etiqueta="Término"
                                error={errores.fin}
                              >
                                <input
                                  id="f-fi"
                                  className="in"
                                  type="date"
                                  min={c.inicio || undefined}
                                  value={c.fin}
                                  aria-invalid={!!errores.fin}
                                  onChange={(e) =>
                                    cambiar("fin", e.target.value)
                                  }
                                />
                              </Campo>
                            )}
                            {T.rango && fechasOk && (
                              <span className="dur w2" aria-live="polite">
                                {diasNaturales(c.inicio, c.fin)} días naturales
                                · {habiles(c.inicio, c.fin, datos.inhabiles)}{" "}
                                hábiles
                              </span>
                            )}
                            <div
                              className={`fl w2${errores.subtipo ? " err" : ""}`}
                            >
                              <span className="lb">
                                {T.etiquetaSubtipo}
                                <em>*</em>
                              </span>
                              <div
                                className="chips"
                                role="radiogroup"
                                aria-label={T.etiquetaSubtipo}
                              >
                                {T.subtipos.map((o) => (
                                  <button
                                    key={o}
                                    className={`ch${c.subtipo === o ? " on" : ""}`}
                                    type="button"
                                    role="radio"
                                    aria-checked={c.subtipo === o}
                                    onClick={() => cambiar("subtipo", o)}
                                  >
                                    {o}
                                  </button>
                                ))}
                              </div>
                              {errores.subtipo && (
                                <span className="fe">{errores.subtipo}</span>
                              )}
                            </div>
                            {T.etiquetaTexto && (
                              <Campo
                                id="f-tx"
                                etiqueta={T.etiquetaTexto}
                                error={errores.texto}
                                ancho
                              >
                                <input
                                  id="f-tx"
                                  className="in"
                                  value={c.texto}
                                  aria-invalid={!!errores.texto}
                                  onChange={(e) =>
                                    cambiar("texto", e.target.value)
                                  }
                                />
                              </Campo>
                            )}
                            <Campo
                              id="f-ob"
                              etiqueta={T.etiquetaObservaciones}
                              error={errores.observaciones}
                              ancho
                            >
                              <textarea
                                id="f-ob"
                                className="in ta"
                                rows={3}
                                value={c.observaciones}
                                aria-invalid={!!errores.observaciones}
                                onChange={(e) =>
                                  cambiar("observaciones", e.target.value)
                                }
                              />
                              <span
                                className={`cnt${c.observaciones.trim().length >= 10 ? " full" : ""}`}
                              >
                                {c.observaciones.trim().length} / 10 mín.
                              </span>
                            </Campo>
                            <div className="fl w2">
                              <label htmlFor="f-rf">
                                Referencia documental{" "}
                                <small
                                  style={{
                                    textTransform: "none",
                                    letterSpacing: 0,
                                    color: "#6B6670",
                                  }}
                                >
                                  (opcional)
                                </small>
                              </label>
                              <input
                                id="f-rf"
                                className="in"
                                placeholder="Ej. Memorándum DGRT/1123/2026"
                                value={c.referencia}
                                onChange={(e) =>
                                  cambiar("referencia", e.target.value)
                                }
                              />
                            </div>
                          </div>
                        )}
                        {p &&
                          cx.map((x) => (
                            <div key={x.periodo.id} className="cx" role="alert">
                              <span className="cx-ic" aria-hidden="true">
                                <CircleAlert size={20} strokeWidth={2.4} />
                              </span>
                              <div>
                                <b>Cruce con vacaciones programadas</b>
                                <p>
                                  {x.dias.length}{" "}
                                  {x.dias.length === 1
                                    ? "día hábil"
                                    : "días hábiles"}{" "}
                                  de esta licencia ({listaDias(x.dias)}){" "}
                                  {x.dias.length === 1 ? "cae" : "caen"} dentro
                                  de sus vacaciones programadas del{" "}
                                  {rango(x.periodo.inicio, x.periodo.fin, true)}
                                  .
                                </p>
                                <Franja
                                  chica
                                  cruce={x.dias}
                                  dias={franja(
                                    c.inicio,
                                    finReal,
                                    x.periodo.inicio,
                                    x.periodo.fin,
                                    datos.inhabiles,
                                  )}
                                />
                                <small>
                                  Al guardar se generará un aviso para{" "}
                                  {p.nombre} con estos días y el PDF de la
                                  licencia como soporte para reprogramar.
                                </small>
                              </div>
                            </div>
                          ))}
                        {p && tipo === "lmd" && fechasOk && !cx.length && (
                          <div className="cx ok">
                            <span className="cx-ic" aria-hidden="true">
                              <Check size={18} strokeWidth={2.6} />
                            </span>
                            <div>
                              <b>Sin cruce con vacaciones</b>
                              <p>
                                La licencia no coincide con vacaciones
                                programadas de {p.nombre}.
                              </p>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    {paso === 3 && T && p && (
                      <>
                        <h3 className="disp fm-t">Documento .PDF</h3>
                        <label
                          className={`pz-dz${arrastre ? " drag" : ""}${errorArchivo ? " bad" : ""}${archivo ? " has" : ""}${errores.pdf ? " need" : ""}`}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setArrastre(true);
                          }}
                          onDragLeave={() => setArrastre(false)}
                          onDrop={soltar}
                        >
                          <input
                            type="file"
                            accept="application/pdf,.pdf"
                            className="dz-in"
                            aria-label="Elegir documento PDF"
                            onChange={elegir}
                          />
                          {archivo ? (
                            <>
                              <span className="pz-file">
                                <span className="pdf-ic lg">
                                  <i />
                                  PDF
                                </span>
                                <span>
                                  <b>{archivo.nombre}</b>
                                  <small>
                                    {tamaño(archivo.kb)} · {archivo.paginas}{" "}
                                    {archivo.paginas === 1
                                      ? "página"
                                      : "páginas"}
                                  </small>
                                </span>
                                <span className="pz-ok">
                                  <Check
                                    size={14}
                                    strokeWidth={3}
                                    aria-hidden="true"
                                  />
                                  Formato válido
                                </span>
                              </span>
                              <span className="pz-rep">
                                Arrastra otro PDF o haz clic para reemplazarlo
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="pz-sheet" aria-hidden="true">
                                <i />
                                <i />
                                <i />
                                <em>PDF</em>
                              </span>
                              <b className="disp">
                                Arrastra aquí el PDF de la incidencia
                              </b>
                              <span>
                                o haz clic para elegirlo · solo .PDF · máximo 10
                                MB
                              </span>
                            </>
                          )}
                        </label>
                        {errorArchivo && (
                          <div className="cx bad" role="alert">
                            <span className="cx-ic" aria-hidden="true">
                              <X size={18} strokeWidth={2.6} />
                            </span>
                            <div>
                              <b>Formato no válido</b>
                              <p>{errorArchivo}</p>
                            </div>
                          </div>
                        )}
                        {errores.pdf && !errorArchivo && (
                          <span className="fe" role="alert">
                            {errores.pdf}
                          </span>
                        )}
                        {archivo && (
                          <div className="pz-act">
                            <button
                              className="pill-btn ghost"
                              type="button"
                              onClick={() => setArchivo(null)}
                            >
                              Quitar archivo
                            </button>
                            <a
                              className="pill-btn ghost"
                              href={archivo.url}
                              target="_blank"
                              rel="noopener"
                              style={{ textDecoration: "none" }}
                            >
                              Abrir para revisar ↗
                            </a>
                          </div>
                        )}
                        <div className="sum">
                          <span className="lb">Resumen del registro</span>
                          <dl>
                            {(
                              [
                                [
                                  "Colaborador",
                                  `${nombreCompleto(p)} · N.º ${p.numero}`,
                                ],
                                ["Tipo", T.nombre],
                                [FOLIO[T.id][0], c.folio.trim().toUpperCase()],
                                [T.etiquetaSubtipo, c.subtipo],
                                [
                                  T.etiquetaFecha,
                                  T.rango
                                    ? rango(c.inicio, c.fin, true)
                                    : fechaLarga(c.inicio),
                                ],
                                ["Fecha de registro", fechaLarga(c.registro)],
                              ] as const
                            ).map(([k, v]) => (
                              <div key={k}>
                                <dt>{k}</dt>
                                <dd>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                        {cx.map((x) => (
                          <div key={x.periodo.id} className="cx">
                            <span className="cx-ic" aria-hidden="true">
                              <MessageSquare size={18} strokeWidth={2.4} />
                            </span>
                            <div>
                              <b>Aviso para {p.nombre}</b>
                              <p className="q">
                                «
                                {mensajeAviso(
                                  p.nombre,
                                  folioVista,
                                  [c.inicio, finReal],
                                  [x.periodo.inicio, x.periodo.fin],
                                  x.dias,
                                )}
                                »
                              </p>
                            </div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                  <div className="md-foot">
                    {paso > 1 && (
                      <button
                        className="pill-btn ghost lg"
                        type="button"
                        disabled={guardando}
                        onClick={() => {
                          setPaso(paso - 1);
                          setErrores({});
                        }}
                      >
                        ← Atrás
                      </button>
                    )}
                    <span
                      className={n || errorServidor ? "fe" : "og-tip"}
                      role={n || errorServidor ? "alert" : undefined}
                      style={{ marginRight: "auto" }}
                    >
                      {errorServidor ||
                        (n
                          ? `Revisa ${n === 1 ? "1 campo marcado" : `${n} campos marcados`}.`
                          : "Los campos con * son obligatorios")}
                    </span>
                    <button
                      className="pill-btn ghost lg"
                      type="button"
                      disabled={guardando}
                      onClick={pedirCierre}
                    >
                      Cancelar
                    </button>
                    <button
                      className="pill-btn lg go"
                      type="button"
                      aria-busy={guardando}
                      disabled={guardando}
                      onClick={avanzar}
                    >
                      {guardando && (
                        <span className="og-spin" aria-hidden="true" />
                      )}
                      {paso < 3
                        ? "Continuar"
                        : guardando
                          ? "Guardando…"
                          : "Guardar incidencia"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {confirmar && (
          <>
            <div
              className="ov dark ov-x"
              style={{ zIndex: 48 }}
              aria-hidden="true"
              onClick={() => setConfirmar(false)}
            />
            <div className="md-wrap" style={{ zIndex: 49 }}>
              <div
                className="cfm"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="fask-t"
                aria-describedby="fask-d"
              >
                <span className="cfm-ic" aria-hidden="true">
                  <CircleAlert size={22} strokeWidth={2.4} />
                </span>
                <b className="disp" id="fask-t">
                  ¿Descartar esta incidencia?
                </b>
                <p id="fask-d">
                  Se perderán los datos capturados
                  {archivo ? ` y el PDF adjuntado (${archivo.nombre})` : ""}. La
                  incidencia no se guardará.
                </p>
                <div className="cfm-f">
                  <button
                    ref={seguir}
                    className="pill-btn ghost lg"
                    type="button"
                    onClick={() => setConfirmar(false)}
                  >
                    Seguir capturando
                  </button>
                  <button
                    className="pill-btn red lg"
                    type="button"
                    onClick={alCerrar}
                  >
                    Descartar incidencia
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </Capa>
  );
}

function Campo({
  id,
  etiqueta,
  error,
  ancho = false,
  children,
}: {
  id: string;
  etiqueta: string;
  error: string | undefined;
  ancho?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={`fl${ancho ? " w2" : ""}${error ? " err" : ""}`}>
      <label htmlFor={id}>
        {etiqueta}
        <em>*</em>
      </label>
      {children}
      {error && <span className="fe">{error}</span>}
    </div>
  );
}

function Hecho({
  hecho,
  datos,
  alVer,
  alOtra,
}: {
  hecho: { incidencia: Incidencia; avisos: readonly AvisoCruce[] };
  datos: DatosModulo;
  alVer: (ruta: string) => void;
  alOtra: () => void;
}) {
  const { incidencia: r, avisos } = hecho;
  const p = datos.personas.get(r.colaborador);
  const primero = useRef<HTMLButtonElement>(null);
  useEffect(() => primero.current?.focus(), []);
  if (!p) return null;
  return (
    <div className="md-body dn" role="status">
      <span className="dn-ic" aria-hidden="true">
        <Check size={40} strokeWidth={2.6} />
      </span>
      <span className="xp-ey">Incidencia registrada</span>
      <h3 className="disp">
        {TIPO[r.tipo].nombre} · {r.folio}
      </h3>
      <p>
        Quedó en la bitácora y en el expediente de {nombreCompleto(p)}, con su
        PDF adjunto.
      </p>
      {avisos.map((a) => {
        const v = datos.periodos.find((x) => x.id === a.periodo);
        return (
          v && (
            <div key={a.id} className="cx">
              <span className="cx-ic" aria-hidden="true">
                <MessageSquare size={18} strokeWidth={2.4} />
              </span>
              <div>
                <b>Aviso de cruce generado</b>
                <p className="q">
                  «
                  {mensajeAviso(
                    p.nombre,
                    r.folio,
                    [r.inicio, r.fin],
                    [v.inicio, v.fin],
                    a.dias,
                  )}
                  »
                </p>
              </div>
            </div>
          )
        );
      })}
      <div className="dn-f">
        <button
          ref={primero}
          className="pill-btn lg"
          type="button"
          onClick={() => alVer("/incidencias/bitacora")}
        >
          Ver en la bitácora
        </button>
        {avisos[0] && (
          <button
            className="pill-btn ghost lg"
            type="button"
            onClick={() => alVer(`/incidencias/avisos?aviso=${avisos[0]!.id}`)}
          >
            Ver aviso
          </button>
        )}
        <button className="pill-btn ghost lg" type="button" onClick={alOtra}>
          Registrar otra
        </button>
      </div>
    </div>
  );
}
