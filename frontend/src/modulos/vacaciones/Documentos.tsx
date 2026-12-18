import { useState } from "react";
import { Search } from "lucide-react";
import { Aviso } from "../../componentes/Aviso";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import {
  useMenosMovimiento,
  useTemporizadores,
} from "../../utilidades/movimiento";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { hoyIso } from "../colaboradores/reglas";
import { nombreCorto } from "./calendario/VistasCalendario";
import { rango } from "./reglas";
import {
  camposSolicitud,
  docxRemision,
  docxSolicitud,
  filasRemision,
} from "./reglasDocumentos";
import { coincideSolicitud, ETIQUETA_ESTADO } from "./reglasSolicitudes";
import { usePrograma, type DatosVacaciones } from "./usePrograma";
import "../colaboradores/colaboradores.css";
import "./vacaciones.css";

export function Documentos() {
  useTituloDocumento("Documentos · Vacaciones");
  const { estado, reintentar } = usePrograma();
  if (estado.fase === "error")
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">
          No se pudo cargar el programa de vacaciones.
        </h2>
        <p className="e-p">
          Los documentos se llenan con él. Vuelve a intentarlo.
        </p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );
  return <Generador datos={estado.fase === "listo" ? estado : null} />;
}

type Tipo = "rem" | "sol";
interface Archivo {
  readonly nombre: string;
  readonly tamaño: string;
  readonly url: string;
  readonly hora: string;
}
type Generacion =
  | { fase: "ocupado"; etapa: string; avance: number }
  | ({ fase: "listo" } & Archivo)
  | { fase: "error" }
  | null;

const TIPOS = [
  {
    id: "rem",
    n: "01",
    titulo: "Remisión de los Periodos Vacacionales",
    texto:
      "Listado anual de los 4 periodos de cada colaborador (2 por semestre), antes de abrir los cambios.",
  },
  {
    id: "sol",
    n: "02",
    titulo: "Solicitud de Cambio de Vacaciones",
    texto:
      "Formato del cambio de un periodo: fechas originales, nuevas, aprobación del Director y firma de la Coordinación.",
  },
] as const;
const ETAPAS: Record<Tipo, readonly string[]> = {
  rem: [
    "Reuniendo periodos aprobados…",
    "Armando la tabla por Dirección…",
    "Empaquetando el archivo .docx…",
  ],
  sol: [
    "Leyendo la solicitud…",
    "Llenando el formato…",
    "Empaquetando el archivo .docx…",
  ],
};

function Generador({ datos }: { datos: DatosVacaciones | null }) {
  const hoy = hoyIso(new Date());
  const actual = Number(hoy.slice(0, 4));
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const [tipo, setTipo] = useState<Tipo>("rem");
  const [año, setAño] = useState(actual + 1);
  const [direccion, setDireccion] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [elegida, setElegida] = useState("");
  const [gen, setGen] = useState<Generacion>(null);
  const [generados, setGenerados] = useState<Archivo[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  const cambiar =
    <T,>(fijar: (v: T) => void) =>
    (v: T) => {
      fijar(v);
      setGen(null);
    };

  const filas = datos ? filasRemision(datos, año, direccion) : [];
  const personas = new Set(filas.map((f) => f.numero)).size;
  const solicitudes = datos
    ? datos.programa.solicitudes
        .filter((s) =>
          coincideSolicitud(s, datos.personas.get(s.colaborador), busqueda, ""),
        )
        .slice(0, 8)
    : [];
  const solicitud = datos?.programa.solicitudes.find((s) => s.id === elegida);
  const campos = solicitud && datos ? camposSolicitud(solicitud, datos) : null;
  const alcance = direccion
    ? (DIRECCIONES.find((d) => d.id === direccion)?.nombre ?? "")
    : "Coordinación General de Operación Ferroviaria de Pasajeros · 3 direcciones";
  const puede = tipo === "rem" ? filas.length > 0 : !!solicitud;
  const ocupado = gen?.fase === "ocupado";

  function generar() {
    if (!datos || !puede || ocupado) return;
    const etapas = ETAPAS[tipo];
    const paso = reducido ? 80 : 420;
    setGen({ fase: "ocupado", etapa: etapas[0]!, avance: 8 });
    etapas.forEach((etapa, i) =>
      despues(paso * (i + 1), () =>
        setGen({ fase: "ocupado", etapa, avance: [34, 68, 92][i]! }),
      ),
    );
    despues(paso * 4, () => {
      try {
        const dir = DIRECCIONES.find((d) => d.id === direccion);
        const [nombre, blob] =
          tipo === "rem"
            ? [
                `Remision_Periodos_Vacacionales_${año}${dir ? `_Dir${dir.numero}` : ""}.docx`,
                docxRemision(
                  filas,
                  año,
                  dir?.nombre ?? "Direcciones 1, 2 y 3",
                  hoy,
                ),
              ]
            : [
                `Solicitud_Cambio_Vacaciones_${solicitud!.folio}.docx`,
                docxSolicitud(solicitud!, datos),
              ];
        const a: Archivo = {
          nombre,
          tamaño: `${(blob.size / 1024).toFixed(1)} KB`,
          url: URL.createObjectURL(blob),
          hora: `Hoy · ${new Date().toTimeString().slice(0, 5)}`,
        };
        setGen({ fase: "listo", ...a });
        setGenerados((g) => [a, ...g].slice(0, 5));
        setAviso(`Documento listo: ${nombre}`);
        despues(4200, () => setAviso(null));
      } catch {
        setGen({ fase: "error" });
      }
    });
  }

  return (
    <div className="vac flex flex-col gap-4">
      <section className="dc-cards" role="tablist" aria-label="Documentos">
        {TIPOS.map((t, i) => (
          <button
            key={t.id}
            className={`dc-c ${t.id}${tipo === t.id ? " on" : ""}`}
            type="button"
            role="tab"
            aria-selected={tipo === t.id}
            onClick={() => cambiar(setTipo)(t.id)}
            style={{ animationDelay: `${i * 0.08}s` }}
          >
            <span className="dc-n disp num">{t.n}</span>
            <span className="dc-ext">Word · .docx</span>
            <b className="disp">{t.titulo}</b>
            <span>{t.texto}</span>
            <span className="dc-sheet" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          </button>
        ))}
      </section>

      {!datos ? (
        <div className="dc-wrap" aria-busy="true" aria-label="Cargando">
          <div className="sk" style={{ height: 420 }} />
          <div className="sk" style={{ height: 560, animationDelay: ".1s" }} />
        </div>
      ) : (
        <section className="dc-wrap" role="tabpanel">
          <div className="dc-par">
            <span className="og-p-ey">Parámetros</span>
            {tipo === "rem" ? (
              <>
                <div className="fl">
                  <span className="lb">Año del programa</span>
                  <div className="seg" role="group" aria-label="Año">
                    {[actual, actual + 1].map((y) => (
                      <button
                        key={y}
                        className={año === y ? "on" : ""}
                        type="button"
                        aria-pressed={año === y}
                        onClick={() => cambiar(setAño)(y)}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="fl">
                  <span className="lb">Direcciones</span>
                  <div className="dc-dirs">
                    {[
                      {
                        id: "",
                        etiqueta: "Las 3 direcciones",
                        color: "#0F7B62",
                      },
                      ...DIRECCIONES.filter((d) => d.id !== "cg").map((d) => ({
                        id: d.id,
                        etiqueta: `${d.numero} · ${d.corto}`,
                        color: d.color,
                      })),
                    ].map((d) => (
                      <button
                        key={d.id}
                        className={`dc-dir${direccion === d.id ? " on" : ""}`}
                        type="button"
                        aria-pressed={direccion === d.id}
                        onClick={() => cambiar(setDireccion)(d.id)}
                        style={{ "--c": d.color } as React.CSSProperties}
                      >
                        <i aria-hidden="true" />
                        {d.etiqueta}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="dc-kp">
                  <div>
                    <b className="disp num">{filas.length}</b>
                    <span>periodos</span>
                  </div>
                  <div>
                    <b className="disp num">{personas}</b>
                    <span>colaboradores</span>
                  </div>
                  <div>
                    <b className="disp num">
                      {filas.reduce((n, f) => n + f.dias, 0)}
                    </b>
                    <span>días hábiles</span>
                  </div>
                </div>
                <p className="og-tip">
                  Incluye solo periodos aprobados o firmados. Se genera antes de
                  abrir los cambios de los colaboradores.
                </p>
              </>
            ) : (
              <>
                <label className="dx-q" style={{ flex: "none" }}>
                  <Search
                    size={16}
                    strokeWidth={2.2}
                    color="#5E5A63"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    placeholder="Folio o colaborador…"
                    aria-label="Buscar solicitud para el formato"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                  />
                </label>
                <div
                  className="dc-reqs"
                  role="listbox"
                  aria-label="Solicitudes"
                >
                  {solicitudes.map((s) => {
                    const p = datos.personas.get(s.colaborador);
                    return (
                      <button
                        key={s.id}
                        className={`dc-req${elegida === s.id ? " on" : ""}`}
                        type="button"
                        role="option"
                        aria-selected={elegida === s.id}
                        onClick={() => cambiar(setElegida)(s.id)}
                      >
                        <b className="num">{s.folio}</b>
                        <span>
                          {p ? nombreCorto(p) : ""} · {rango(s.inicio, s.fin)}
                        </span>
                        <span className={`ve ${s.estado}`}>
                          {ETIQUETA_ESTADO[s.estado]}
                        </span>
                      </button>
                    );
                  })}
                  {!solicitudes.length && (
                    <p className="og-tip">Ninguna solicitud coincide.</p>
                  )}
                </div>
              </>
            )}
            <div className="dc-go">
              <span className="og-tip">
                {tipo === "rem"
                  ? filas.length
                    ? `${filas.length} periodos de ${personas} colaboradores`
                    : "No hay periodos aprobados con estos parámetros"
                  : solicitud
                    ? `Formato para ${nombreCorto(datos.personas.get(solicitud.colaborador)!)}`
                    : "Elige una solicitud para llenar el formato"}
              </span>
              <button
                className="pill-btn lg go"
                type="button"
                aria-disabled={!puede || ocupado}
                onClick={generar}
              >
                {ocupado && <span className="og-spin" aria-hidden="true" />}
                {ocupado ? "Generando…" : "Generar documento .docx"}
              </button>
              {gen?.fase === "ocupado" && (
                <div className="dc-pr" aria-live="polite">
                  <span>{gen.etapa}</span>
                  <div className="up-pb">
                    <i style={{ width: `${gen.avance}%` }} />
                  </div>
                </div>
              )}
              {gen?.fase === "listo" && (
                <div className="dc-ok" aria-live="polite">
                  <span className="dc-ok-ic" aria-hidden="true">
                    W
                  </span>
                  <div>
                    <b>{gen.nombre}</b>
                    <small>{gen.tamaño} · listo para descargar</small>
                  </div>
                  <a className="pill-btn" href={gen.url} download={gen.nombre}>
                    Descargar
                  </a>
                </div>
              )}
              {gen?.fase === "error" && (
                <span className="fe" role="alert">
                  No se pudo generar el archivo en este navegador. Inténtalo de
                  nuevo.
                </span>
              )}
            </div>
            {generados.length > 0 && (
              <div className="dc-hist">
                <span className="lb">Generados en esta sesión</span>
                {generados.map((g, i) => (
                  <a
                    key={g.url}
                    className="dc-h"
                    href={g.url}
                    download={g.nombre}
                    style={{ animationDelay: `${i * 0.05}s` }}
                  >
                    <span className="dc-ok-ic sm" aria-hidden="true">
                      W
                    </span>
                    <span>
                      <b>{g.nombre}</b>
                      <small>
                        {g.hora} · {g.tamaño}
                      </small>
                    </span>
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="dc-pv" aria-label="Vista previa del documento">
            <div className="paper" key={tipo}>
              <div className="pp-h">
                <span className="pp-logo" aria-hidden="true" />
                <div>
                  <small>Tren Maya · CGOFP</small>
                  <b>
                    Coordinación General de Operación Ferroviaria de Pasajeros
                  </b>
                </div>
                <span className="pp-tag">Vista previa</span>
              </div>
              {tipo === "rem" ? (
                <>
                  <h3 className="pp-t">
                    Remisión de los Periodos Vacacionales {año}
                  </h3>
                  <p className="pp-s">{alcance}</p>
                  {filas.length ? (
                    <table className="pp-tb">
                      <thead>
                        <tr>
                          {[
                            "#",
                            "N.º",
                            "Nombre completo",
                            "Dir.",
                            "Denominación",
                            "Periodo",
                            "Fechas",
                            "Días",
                          ].map((h) => (
                            <th key={h}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {filas.slice(0, 9).map((r, i) => (
                          <tr key={i}>
                            <td className="num">{i + 1}</td>
                            <td className="num">{r.numero}</td>
                            <td>{r.nombre}</td>
                            <td className="num">{r.direccion}</td>
                            <td>{r.denominacion}</td>
                            <td className="num">{r.periodo}</td>
                            <td>
                              {r.fechas}
                              {r.licencia && " · reprogramar"}
                            </td>
                            <td className="num">{r.dias}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="pp-empty">
                      No hay periodos aprobados para estos parámetros.
                    </p>
                  )}
                  {filas.length > 9 && (
                    <p className="pp-more">
                      … y {filas.length - 9} registros más en el documento
                    </p>
                  )}
                  <div className="pp-sig">
                    <span>Elaboró</span>
                    <span>Revisó</span>
                    <span>Autorizó</span>
                  </div>
                </>
              ) : (
                <>
                  <h3 className="pp-t">
                    Formato para Solicitud de Cambio de Vacaciones
                  </h3>
                  {solicitud && campos ? (
                    <>
                      <p className="pp-s">
                        Folio <span className="num">{solicitud.folio}</span> ·{" "}
                        <span className={`ve ${solicitud.estado}`}>
                          {campos.estado}
                        </span>
                      </p>
                      <dl className="pp-dl">
                        {(
                          [
                            ["Nombre completo", campos.nombre],
                            ["N.º de empleado", campos.numero],
                            ["Dirección", campos.direccion, "w2"],
                            ["Denominación", campos.denominacion],
                            ["Sede", campos.sede],
                            ["Periodo original", campos.original, "w2"],
                            [
                              "Periodo solicitado",
                              `${campos.nuevo} · ${campos.dias} días hábiles`,
                              "w2 hi",
                            ],
                            ["Motivo", campos.motivo, "w2"],
                            ["Fecha de solicitud", campos.fecha],
                            [
                              "Responsable que autorizó",
                              `${solicitud.resolvio ? `Aprobó ${solicitud.resolvio}` : "Director: pendiente"} · ${solicitud.firmo ? `firmó ${solicitud.firmo}` : "firma pendiente"}`,
                            ],
                          ] as const
                        ).map(([dt, dd, cls]) => (
                          <div key={dt} className={cls}>
                            <dt>{dt}</dt>
                            <dd>{dd}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className="pp-sig">
                        <span>Colaborador</span>
                        <span>Jefe inmediato</span>
                        <span>Autorizó</span>
                      </div>
                    </>
                  ) : (
                    <p className="pp-empty">
                      Elige una solicitud a la izquierda para llenar el formato.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </section>
      )}
      {aviso && <Aviso texto={aviso} />}
    </div>
  );
}
