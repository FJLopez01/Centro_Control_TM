import { useRef, useState, type DragEvent } from "react";
import { Link } from "react-router";
import { Check, Upload } from "lucide-react";
import { Aviso } from "../../componentes/Aviso";
import { Capa } from "../../componentes/Capa";
import { useDialogo } from "../../componentes/useDialogo";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { useServicios } from "../../servicios/ServiciosContexto";
import { leerXlsx } from "../../utilidades/leerXlsx";
import {
  useMenosMovimiento,
  useTemporizadores,
} from "../../utilidades/movimiento";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { hoyIso } from "../colaboradores/reglas";
import { colorDe, nombreCorto } from "./calendario/VistasCalendario";
import { rango } from "./reglas";
import {
  archivoEjemplo,
  leerCsv,
  plantillaCsv,
  seImporta,
  sinEncabezado,
  validarCarga,
  type FilaCarga,
} from "./reglasCarga";
import { usePrograma, type DatosVacaciones } from "./usePrograma";
import "../colaboradores/colaboradores.css";
import "./vacaciones.css";

export function CargaMasiva() {
  useTituloDocumento("Carga masiva · Vacaciones");
  const { estado, reintentar, refrescar } = usePrograma();
  if (estado.fase === "cargando")
    return (
      <div className="vac sk up-skel" aria-busy="true" aria-label="Cargando" />
    );
  if (estado.fase === "error")
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">
          No se pudo cargar el programa de vacaciones.
        </h2>
        <p className="e-p">
          Sin él no se pueden revisar empalmes ni saldos. Vuelve a intentarlo.
        </p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );
  return <Carga datos={estado} refrescar={refrescar} />;
}

interface Archivo {
  readonly nombre: string;
  readonly tamaño: string;
  readonly tipo: string;
}

type Fase = "archivo" | "leyendo" | "revision" | "importando" | "hecho";

const NIVEL = { ok: "Válido", warn: "Advertencia", err: "Error" } as const;

function Carga({
  datos,
  refrescar,
}: {
  datos: DatosVacaciones;
  refrescar: () => Promise<void>;
}) {
  const hoy = hoyIso(new Date());
  const { vacaciones } = useServicios();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const esperar = (ms: number) =>
    new Promise<void>((r) => despues(reducido ? 0 : ms, r));
  const [fase, setFase] = useState<Fase>("archivo");
  const [archivo, setArchivo] = useState<Archivo | null>(null);
  const [etapa, setEtapa] = useState(0);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const [arrastrando, setArrastrando] = useState(false);
  const [filas, setFilas] = useState<FilaCarga[]>([]);
  const [soloProblemas, setSoloProblemas] = useState(false);
  const [excluidas, setExcluidas] = useState<ReadonlySet<number>>(new Set());
  const [preguntar, setPreguntar] = useState(false);
  const [avance, setAvance] = useState(0);
  const [resumen, setResumen] = useState<{
    periodos: number;
    personas: number;
    omitidas: number;
    año: number;
  } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const fallar = (texto: string) => {
    setFase("archivo");
    setError(texto);
    setIntento((n) => n + 1);
  };

  async function abrir(
    nombre: string,
    tamaño: number,
    leer: () => Promise<string[][]>,
  ) {
    setArchivo({
      nombre,
      tamaño: tamaño ? `${(tamaño / 1024).toFixed(1)} KB` : "",
      tipo: nombre.split(".").pop() ?? "",
    });
    setError("");
    setEtapa(0);
    setFase("leyendo");
    let crudo: string[][];
    try {
      [crudo] = await Promise.all([leer(), esperar(500)]);
    } catch (e) {
      fallar(e instanceof Error ? e.message : "No se pudo leer el archivo.");
      return;
    }
    if (!crudo.length) return fallar("El archivo no tiene registros.");
    setEtapa(1);
    await esperar(600);
    setFilas(
      validarCarga(
        crudo,
        { ...datos, licencias: datos.programa.licencias },
        hoy,
      ),
    );
    setExcluidas(new Set());
    setSoloProblemas(false);
    setFase("revision");
  }

  function elegir(f: File | undefined) {
    if (!f) return;
    const ext = (f.name.split(".").pop() ?? "").toLowerCase();
    if (ext !== "csv" && ext !== "xlsx")
      return fallar(`Formato no admitido (.${ext}). Usa .xlsx o .csv.`);
    void abrir(f.name, f.size, async () =>
      ext === "csv"
        ? leerCsv(await f.text())
        : sinEncabezado(await leerXlsx(await f.arrayBuffer())),
    );
  }

  const año = Number(hoy.slice(0, 4)) + 1;
  function ejemplo() {
    const texto = archivoEjemplo(datos.plantilla, datos.periodos, año);
    void abrir(`ejemplo_vacaciones_${año}.csv`, texto.length, async () =>
      leerCsv(texto),
    );
  }

  function descargarPlantilla() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["﻿" + plantillaCsv(año)], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "plantilla_vacaciones.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
  }

  const incluidas = filas.filter((f) => seImporta(f, excluidas));
  const periodos = incluidas.reduce((n, f) => n + f.bloques.length, 0);
  const cuenta = (nivel: FilaCarga["nivel"]) =>
    filas.filter((f) => f.nivel === nivel).length;
  const porDireccion = DIRECCIONES.map((d) => {
    const total = filas.filter((f) => f.persona?.direccion === d.id).length;
    const n = incluidas.filter((f) => f.persona?.direccion === d.id).length;
    return { d, n, total };
  }).filter((x) => x.d.id !== "cg" || x.total);

  async function importar() {
    setPreguntar(false);
    setFase("importando");
    setAvance(0);
    const lista = incluidas.flatMap((f) =>
      [...f.bloques]
        .sort((a, b) => a.inicio.localeCompare(b.inicio))
        .map((b) => ({
          colaborador: f.persona!.id,
          inicio: b.inicio,
          dias: b.dias,
        })),
    );
    try {
      for (const p of reducido ? [] : [18, 41, 67, 88]) {
        setAvance(p);
        await esperar(220);
      }
      const n = await vacaciones.importarPeriodos(lista);
      setAvance(100);
      await refrescar();
      const primero = lista.map((x) => x.inicio).sort()[0] ?? `${año}-01-01`;
      setResumen({
        periodos: n,
        personas: incluidas.length,
        omitidas: filas.length - incluidas.length,
        año: Number(primero.slice(0, 4)),
      });
      setFase("hecho");
      setAviso(
        `${n} periodos de ${incluidas.length} colaboradores importados al calendario`,
      );
      despues(4200, () => setAviso(null));
    } catch (e) {
      setFase("revision");
      setAviso(e instanceof Error ? e.message : "No se pudo importar.");
      despues(4200, () => setAviso(null));
    }
  }

  function reiniciar() {
    setFase("archivo");
    setArchivo(null);
    setFilas([]);
    setError("");
  }

  const paso = fase === "archivo" ? 0 : fase === "hecho" ? 2 : 1;
  const arrastre = (e: DragEvent) => {
    e.preventDefault();
    if (!arrastrando) setArrastrando(true);
  };

  return (
    <div className="vac flex flex-col gap-4">
      <section className="up-top up d5">
        <ol className="up-steps" aria-label="Pasos de la carga">
          {["Archivo", "Validación", "Confirmación"].map((l, i) => (
            <li
              key={l}
              className={`${paso === i ? "on" : ""}${i < paso || (fase === "hecho" && i === 2) ? " done" : ""}`}
              aria-current={paso === i ? "step" : undefined}
            >
              <span className="num">{i + 1}</span>
              {l}
            </li>
          ))}
        </ol>
      </section>

      {fase === "archivo" && (
        <section className="up-0">
          <label
            className={`dz${arrastrando ? " drag" : ""}${error ? " err" : ""}${intento ? ` shk${(intento % 2) + 1}` : ""}`}
            onDragOver={arrastre}
            onDragEnter={arrastre}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              elegir(e.dataTransfer.files[0]);
            }}
          >
            <input
              type="file"
              accept=".xlsx,.csv"
              className="dz-in"
              aria-label="Elegir archivo de vacaciones"
              onChange={(e) => {
                elegir(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <span className="dz-ic" aria-hidden="true">
              <Upload size={34} strokeWidth={2} />
            </span>
            <b className="disp">Arrastra aquí el archivo de vacaciones</b>
            <span>
              o haz clic para elegirlo · <b>.xlsx</b> o <b>.csv</b> · un renglón
              por colaborador · las 3 direcciones en un solo archivo
            </span>
            {error && (
              <span className="fe" role="alert">
                {error}
              </span>
            )}
            <span className="dz-ring" aria-hidden="true" />
          </label>
          <aside className="up-help">
            <span className="og-p-ey">Columnas esperadas</span>
            <ol className="up-cols">
              <li>
                <b>N.º de empleado</b>
                <small>Debe existir en el directorio</small>
              </li>
              <li>
                <b>Nombre</b>
                <small>Se compara con el directorio</small>
              </li>
              <li>
                <b>Periodo 1 · Periodo 2</b>
                <small>Enero a junio · 5 días hábiles cada uno</small>
              </li>
              <li>
                <b>Periodo 3 · Periodo 4</b>
                <small>Julio a diciembre · 5 días hábiles cada uno</small>
              </li>
            </ol>
            <div className="up-fmt">
              <b>Cada celda lleva el rango de fechas</b>
              <span className="num">
                08/02/{año} al 12/02/{año}
              </span>
              <span>
                También: <i className="num">8 al 12 feb {año}</i>
              </span>
            </div>
            <div className="up-fmt j">
              <b>Dos periodos seguidos · 10 días</b>
              <span>
                Escribe el rango completo en el Periodo 1 (o 3) y deja el
                siguiente vacío o con el mismo rango. Solo se unen 1 + 2 o 3 +
                4.
              </span>
            </div>
            <p className="og-tip">
              Antes de guardar se revisan empalmes, duplicados, saldo y
              festivos. Nada se guarda hasta que confirmes.
            </p>
            <div className="flex flex-wrap gap-2">
              <button className="pill-btn" type="button" onClick={ejemplo}>
                Probar con un archivo de ejemplo
              </button>
              <button
                className="pill-btn ghost"
                type="button"
                onClick={descargarPlantilla}
              >
                Descargar plantilla .csv
              </button>
            </div>
          </aside>
        </section>
      )}

      {fase === "leyendo" && (
        <section className="up-1" aria-live="polite">
          <span className="up-orb" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <b className="disp">{archivo?.nombre}</b>
          <span>
            {etapa === 0
              ? `Leyendo ${archivo?.nombre}…`
              : "Validando contra el directorio y el catálogo de festivos…"}
          </span>
        </section>
      )}

      {(fase === "revision" || fase === "importando") && archivo && (
        <section className="up-2">
          <div className="up-file">
            <span className="up-x num">{archivo.tipo}</span>
            <div>
              <b>{archivo.nombre}</b>
              <small>
                {archivo.tamaño}
                {archivo.nombre.startsWith("ejemplo_") && " · datos de prueba"}
              </small>
            </div>
            <button
              className="pill-btn ghost"
              type="button"
              onClick={reiniciar}
              disabled={fase === "importando"}
            >
              Cambiar archivo
            </button>
          </div>
          <div className="up-stats">
            {[
              { n: filas.length, l: "Colaboradores en el archivo", cls: "all" },
              { n: cuenta("ok"), l: "Válidos", cls: "ok" },
              { n: cuenta("warn"), l: "Con advertencias", cls: "warn" },
              { n: cuenta("err"), l: "Con errores · se omiten", cls: "err" },
            ].map((x) => (
              <div key={x.cls} className={`us ${x.cls}`}>
                <b className="disp num">{x.n}</b>
                <span>{x.l}</span>
              </div>
            ))}
          </div>
          <div className="up-dirs">
            {porDireccion.map(({ d, n, total }) => (
              <div key={d.id} className="ud">
                <span>
                  <i style={{ background: d.color }} />
                  {d.numero} · {d.corto}
                </span>
                <b className="num">
                  {n} de {total}
                </b>
                <span className="ud-b">
                  <i
                    style={{
                      width: `${incluidas.length ? Math.round((n / incluidas.length) * 100) : 0}%`,
                      background: d.color,
                    }}
                  />
                </span>
              </div>
            ))}
          </div>
          <div className="up-tbl">
            <div className="up-tbl-h">
              <b className="disp">Registros detectados</b>
              <button
                className={`tg-b${soloProblemas ? " on" : ""}`}
                type="button"
                aria-pressed={soloProblemas}
                onClick={() => setSoloProblemas((v) => !v)}
              >
                <i aria-hidden="true" />
                Solo con problemas
              </button>
            </div>
            <div className="ur ur-h" aria-hidden="true">
              <span>Fila</span>
              <span>N.º</span>
              <span>Colaborador</span>
              <span>Periodo 1</span>
              <span>Periodo 2</span>
              <span>Periodo 3</span>
              <span>Periodo 4</span>
              <span>Resultado</span>
            </div>
            {filas
              .filter((f) => !soloProblemas || f.nivel !== "ok")
              .map((f, i) => {
                const p = f.persona;
                const d = p && DIRECCIONES.find((x) => x.id === p.direccion);
                const entra = seImporta(f, excluidas);
                const dias = f.bloques.reduce((n, b) => n + b.dias, 0);
                return (
                  <div
                    key={f.fila}
                    className={`ur ${f.nivel}${entra ? "" : " off"}`}
                    style={{
                      animationDelay: `${reducido ? 0 : Math.min(i, 16) * 0.03}s`,
                    }}
                  >
                    <span className="num ur-i">{f.fila}</span>
                    <span className="num">{f.numero || "—"}</span>
                    <span className="ur-n">
                      <i
                        style={{ background: p ? colorDe(p).col : "#C9C5BE" }}
                      />
                      <span className="ur-nt">
                        {p ? nombreCorto(p) : f.nombre || "No encontrado"}
                        <small>
                          {p
                            ? `${d?.numero} · ${d?.corto}${f.bloques.length && f.nivel !== "err" ? ` · ${dias} días` : ""}`
                            : "No está en el directorio"}
                        </small>
                      </span>
                    </span>
                    {f.celdas
                      .filter((c) => c.estado !== "unida")
                      .map((c) => {
                        const titulo =
                          c.estado === "vacia"
                            ? "Sin fechas"
                            : c.inicio && c.fin
                              ? rango(c.inicio, c.fin).replace(/ \d{4}$/, "")
                              : c.crudo || "—";
                        const detalle =
                          c.estado === "vacia"
                            ? `Periodo ${c.n}`
                            : !c.inicio
                              ? "Formato no válido"
                              : c.une
                                ? `Periodos ${c.n % 2 ? `${c.n} + ${c.n + 1}` : `${c.n - 1} + ${c.n}`} · ${c.dias} días hábiles`
                                : `${c.dias} ${c.dias === 1 ? "día hábil" : "días hábiles"}`;
                        return (
                          <span
                            key={c.n}
                            className={`up-c ${c.une && c.estado === "ok" ? "join" : c.estado === "vacia" ? "empty" : c.estado}`}
                            style={{ gridColumn: `span ${c.une ? 2 : 1}` }}
                            title={`Periodo ${c.n} · ${c.crudo || "vacío"}`}
                          >
                            <b>{titulo}</b>
                            <small>{detalle}</small>
                          </span>
                        );
                      })}
                    <span className="ur-res">
                      <span className={`ul ${f.nivel}`}>{NIVEL[f.nivel]}</span>
                      {f.nivel === "warn" && (
                        <button
                          className={`ur-inc${entra ? " on" : ""}`}
                          type="button"
                          aria-pressed={entra}
                          aria-label={`${entra ? "Excluir" : "Incluir"} la fila ${f.fila}`}
                          onClick={() =>
                            setExcluidas((s) => {
                              const n = new Set(s);
                              if (n.has(f.fila)) n.delete(f.fila);
                              else n.add(f.fila);
                              return n;
                            })
                          }
                        >
                          {entra ? "Incluido" : "Excluido"}
                        </button>
                      )}
                    </span>
                    {f.mensajes.length > 0 && (
                      <ul className="ur-m">
                        {f.mensajes.map((m, k) => (
                          <li key={k} className={m.tipo}>
                            {m.texto}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
          </div>
          <div className="up-foot">
            <span className="og-tip">
              Un renglón con error se omite completo. Las advertencias se
              incluyen salvo que las excluyas.
            </span>
            <button
              className="pill-btn ghost lg"
              type="button"
              onClick={reiniciar}
              disabled={fase === "importando"}
            >
              Cancelar
            </button>
            <button
              className="pill-btn lg go"
              type="button"
              aria-disabled={!periodos || fase === "importando"}
              onClick={() =>
                periodos && fase === "revision" && setPreguntar(true)
              }
            >
              Importar {periodos} {periodos === 1 ? "periodo" : "periodos"} ·{" "}
              {incluidas.length}{" "}
              {incluidas.length === 1 ? "colaborador" : "colaboradores"}
            </button>
          </div>
          {fase === "importando" && (
            <div
              className="up-prog"
              role="progressbar"
              aria-valuenow={avance}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Importando periodos"
            >
              <b className="disp num">{avance}%</b>
              <span>Guardando periodos en el calendario…</span>
              <div className="up-pb">
                <i style={{ width: `${avance}%` }} />
              </div>
            </div>
          )}
        </section>
      )}

      {fase === "hecho" && resumen && (
        <section className="up-3" aria-live="polite">
          <span className="up-ok" aria-hidden="true">
            <Check size={40} strokeWidth={2.6} />
          </span>
          <span className="e-k">Carga completada</span>
          <h2 className="disp e-t">
            <span className="num">{resumen.periodos}</span> periodos importados
          </h2>
          <p className="e-p">
            De <span className="num">{resumen.personas}</span> colaboradores. Se
            omitieron <span className="num">{resumen.omitidas}</span> renglones.
            Los periodos ya cuentan en el saldo y aparecen en el calendario.
          </p>
          <div className="up-dd">
            {porDireccion.map(({ d, n }) => (
              <span key={d.id}>
                <i style={{ background: d.color }} />
                {d.corto} <b className="num">{n}</b>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              className="btn-w"
              to={`/vacaciones/calendario?vista=anio&fecha=${resumen.año}-01-01`}
            >
              Ver en el calendario
            </Link>
            <button className="btn-w ghost" type="button" onClick={reiniciar}>
              Cargar otro archivo
            </button>
          </div>
        </section>
      )}

      {preguntar && (
        <ConfirmarImportacion
          periodos={periodos}
          personas={incluidas.length}
          omitidas={filas.length - incluidas.length}
          direcciones={porDireccion}
          alCancelar={() => setPreguntar(false)}
          alConfirmar={importar}
        />
      )}
      {aviso && <Aviso texto={aviso} />}
    </div>
  );
}

interface PropsConfirmar {
  readonly periodos: number;
  readonly personas: number;
  readonly omitidas: number;
  readonly direcciones: readonly {
    d: (typeof DIRECCIONES)[number];
    n: number;
  }[];
  readonly alCancelar: () => void;
  readonly alConfirmar: () => void;
}

function ConfirmarImportacion({
  periodos,
  personas,
  omitidas,
  direcciones,
  alCancelar,
  alConfirmar,
}: PropsConfirmar) {
  const caja = useRef<HTMLDivElement>(null);
  useDialogo(caja, alCancelar);
  return (
    <Capa>
      <div className="vac">
        <div
          className="ov dark"
          style={{ zIndex: 46 }}
          aria-hidden="true"
          onClick={alCancelar}
        />
        <div className="md-wrap" style={{ zIndex: 47 }}>
          <div
            className="cfm apr"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="uc-t"
            ref={caja}
          >
            <span className="cfm-ic" aria-hidden="true" />
            <h2 id="uc-t" className="disp">
              Importar <span className="num">{periodos}</span> periodos
            </h2>
            <p>
              De <span className="num">{personas}</span> colaboradores. Se
              agregarán al calendario como programados y se descontarán de los
              saldos. <span className="num">{omitidas}</span>{" "}
              {omitidas === 1
                ? "renglón quedará fuera"
                : "renglones quedarán fuera"}
              .
            </p>
            <div className="up-dd">
              {direcciones.map(({ d, n }) => (
                <span key={d.id}>
                  <i style={{ background: d.color }} />
                  {d.corto} <b className="num">{n}</b>
                </span>
              ))}
            </div>
            <div className="cfm-f">
              <button
                className="pill-btn ghost lg"
                type="button"
                onClick={alCancelar}
              >
                Revisar de nuevo
              </button>
              <button
                className="pill-btn lg go"
                type="button"
                onClick={alConfirmar}
              >
                Confirmar importación
              </button>
            </div>
          </div>
        </div>
      </div>
    </Capa>
  );
}
