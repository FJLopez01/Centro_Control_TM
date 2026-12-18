import { useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Aviso } from "../../componentes/Aviso";
import { Capa } from "../../componentes/Capa";
import { useDialogo } from "../../componentes/useDialogo";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { useServicios } from "../../servicios/ServiciosContexto";
import {
  useMenosMovimiento,
  useTemporizadores,
} from "../../utilidades/movimiento";
import { hoyIso } from "../colaboradores/reglas";
import {
  dia,
  DIAS_SEMANA_LARGOS,
  diaSemana,
  diasDelMes,
  fechaLarga,
  fechaMedia,
  iso,
  MESES_CORTOS,
  primeroDeMes,
} from "./reglas";
import type { DiaInhabil, TipoInhabil } from "./tipos";
import { usePrograma, type DatosVacaciones } from "./usePrograma";
import "../colaboradores/colaboradores.css";
import "./vacaciones.css";

export function Configuracion() {
  useTituloDocumento("Configuración · Vacaciones");
  const { estado, reintentar, refrescar } = usePrograma();
  if (estado.fase === "error")
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">
          No se pudo cargar el catálogo de días inhábiles.
        </h2>
        <p className="e-p">Vuelve a intentarlo en unos segundos.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );
  return (
    <Catalogo
      datos={estado.fase === "listo" ? estado : null}
      refrescar={refrescar}
    />
  );
}

type Pestaña = "all" | TipoInhabil;
const PESTAÑAS: readonly [Pestaña, string][] = [
  ["all", "Todos"],
  ["lft", "Oficiales · LFT"],
  ["emp", "Inhábiles de la empresa"],
];
const finDeSemana = (f: string) => diaSemana(dia(f)) > 4;

/** Periodos y solicitudes pendientes que incluyen la fecha. */
function afectados(d: DatosVacaciones, f: string): number {
  const n = dia(f);
  return (
    d.periodos.filter((e) => e.a <= n && e.b >= n).length +
    d.programa.solicitudes.filter(
      (s) => s.estado === "pend" && dia(s.inicio) <= n && dia(s.fin) >= n,
    ).length
  );
}

function Catalogo({
  datos,
  refrescar,
}: {
  datos: DatosVacaciones | null;
  refrescar: () => Promise<void>;
}) {
  const hoy = hoyIso(new Date());
  const actual = Number(hoy.slice(0, 4));
  const { vacaciones } = useServicios();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const [año, setAño] = useState(actual);
  const [pestaña, setPestaña] = useState<Pestaña>("all");
  const [alta, setAlta] = useState<{
    fecha: string;
    nombre: string;
    tipo: TipoInhabil;
    intento: number;
  } | null>(null);
  const [borrar, setBorrar] = useState<DiaInhabil | null>(null);
  const [nueva, setNueva] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);

  const catalogo = datos?.programa.inhabiles ?? [];
  const delAño = catalogo.filter((h) => h.fecha.startsWith(String(año)));
  const lista = delAño
    .filter((h) => pestaña === "all" || h.tipo === pestaña)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const activos = delAño.filter((h) => h.activo);

  function avisar(texto: string) {
    setAviso(texto);
    despues(4200, () => setAviso(null));
  }
  async function guardar(nuevoCatalogo: DiaInhabil[], texto: string) {
    try {
      await vacaciones.guardarInhabiles(nuevoCatalogo);
      await refrescar();
      avisar(texto);
      return true;
    } catch (e) {
      avisar(
        e instanceof Error ? e.message : "No se pudo guardar el catálogo.",
      );
      return false;
    }
  }
  const alternar = (h: DiaInhabil) =>
    guardar(
      catalogo.map((x) =>
        x.fecha === h.fecha ? { ...x, activo: !x.activo } : x,
      ),
      `${h.nombre} ${h.activo ? "desactivado" : "activado"} · fechas de fin recalculadas`,
    );

  const errores = alta
    ? {
        fecha: !alta.fecha
          ? "Elige una fecha."
          : catalogo.some((h) => h.fecha === alta.fecha)
            ? "Esa fecha ya está en el catálogo."
            : "",
        nombre:
          alta.nombre.trim().length < 3
            ? "Escribe el nombre del día (mínimo 3 letras)."
            : "",
      }
    : { fecha: "", nombre: "" };
  async function agregar() {
    if (!alta) return;
    if (errores.fecha || errores.nombre)
      return setAlta({ ...alta, intento: alta.intento + 1 });
    const h: DiaInhabil = {
      fecha: alta.fecha,
      nombre: alta.nombre.trim(),
      tipo: alta.tipo,
      base: alta.tipo === "lft" ? "Art. 74 LFT" : "Acuerdo interno",
      activo: true,
    };
    if (
      await guardar(
        [...catalogo, h],
        `${h.nombre} agregado · los periodos que lo incluyen se extienden un día`,
      )
    ) {
      setAlta(null);
      setAño(Number(h.fecha.slice(0, 4)));
      setNueva(h.fecha);
      despues(2600, () => setNueva(""));
    }
  }

  return (
    <div className="vac flex flex-col gap-4">
      <section className="cf-top">
        <div className="cf-sum">
          {[
            {
              n: activos.filter((h) => h.tipo === "lft").length,
              l: "Oficiales activos (LFT)",
              cls: "lft",
            },
            {
              n: activos.filter((h) => h.tipo === "emp").length,
              l: "Inhábiles de la empresa activos",
              cls: "emp",
            },
            {
              n: activos.filter((h) => !finDeSemana(h.fecha)).length,
              l: "Caen en día hábil · no se descuentan",
              cls: "hab",
            },
          ].map((x) => (
            <div key={x.cls} className={`cs ${x.cls}`}>
              <b className="disp num">{datos ? x.n : "—"}</b>
              <span>{x.l}</span>
            </div>
          ))}
        </div>
        <div
          className="cf-strip"
          aria-label="Calendario anual de festivos e inhábiles"
        >
          <div className="cf-sh">
            <b className="disp">Mapa del año</b>
            <span>
              <i className="lft" />
              Oficial LFT
            </span>
            <span>
              <i className="emp" />
              Inhábil empresa
            </span>
            <span>
              <i className="off" />
              Inactivo
            </span>
          </div>
          <div className="cf-ms">
            {MESES_CORTOS.map((m, mi) => {
              const p = dia(primeroDeMes(año, mi));
              return (
                <div key={m} className="cf-m">
                  <small>{m}</small>
                  <div className="cf-ds">
                    {Array.from({ length: diasDelMes(año, mi) }, (_, k) => {
                      const f = iso(p + k);
                      const h = delAño.find((x) => x.fecha === f);
                      return (
                        <i
                          key={k}
                          className={`${h ? h.tipo + (h.activo ? "" : " off") : ""}${diaSemana(p + k) > 4 ? " we" : ""}`}
                          title={`${fechaMedia(f)}${h ? ` · ${h.nombre}${h.activo ? "" : " (inactivo)"}` : ""}`}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="c-fbar" aria-label="Catálogo">
        <div className="c-frow">
          <div className="c-seg" role="group" aria-label="Año">
            {[actual, actual + 1].map((y) => (
              <button
                key={y}
                className={año === y ? "on" : ""}
                type="button"
                aria-pressed={año === y}
                onClick={() => setAño(y)}
              >
                {y}
              </button>
            ))}
          </div>
          <div
            className="dx-st cf-tabs"
            role="group"
            aria-label="Tipo de fecha"
          >
            {PESTAÑAS.map(([id, l]) => (
              <button
                key={id}
                className={`${pestaña === id ? "on " : ""}${id}`}
                type="button"
                aria-pressed={pestaña === id}
                onClick={() => setPestaña(id)}
              >
                <i aria-hidden="true" />
                {l}
                <em>
                  {delAño.filter((h) => id === "all" || h.tipo === id).length}
                </em>
              </button>
            ))}
          </div>
          <button
            className="dx-new"
            type="button"
            onClick={() =>
              setAlta({ fecha: "", nombre: "", tipo: "emp", intento: 0 })
            }
          >
            <span className="pl" aria-hidden="true">
              <Plus size={16} strokeWidth={2.6} />
            </span>
            Agregar fecha
          </button>
        </div>
      </section>

      {alta && datos && (
        <section
          className={`cf-add${alta.intento ? ` shk${(alta.intento % 2) + 1}` : ""}`}
          aria-label="Agregar fecha"
        >
          <div className="fg">
            <div className={`fl${alta.intento && errores.fecha ? " err" : ""}`}>
              <label htmlFor="h-d">
                Fecha<em>*</em>
              </label>
              <input
                id="h-d"
                className="in"
                type="date"
                value={alta.fecha}
                onChange={(e) => setAlta({ ...alta, fecha: e.target.value })}
                aria-invalid={!!(alta.intento && errores.fecha)}
              />
              {alta.intento > 0 && errores.fecha && (
                <span className="fe">{errores.fecha}</span>
              )}
            </div>
            <div
              className={`fl${alta.intento && errores.nombre ? " err" : ""}`}
            >
              <label htmlFor="h-n">
                Nombre<em>*</em>
              </label>
              <input
                id="h-n"
                className="in"
                placeholder="Ej. Aniversario del Tren Maya"
                maxLength={60}
                value={alta.nombre}
                onChange={(e) => setAlta({ ...alta, nombre: e.target.value })}
                aria-invalid={!!(alta.intento && errores.nombre)}
              />
              {alta.intento > 0 && errores.nombre && (
                <span className="fe">{errores.nombre}</span>
              )}
            </div>
            <div className="fl">
              <span className="lb">Tipo</span>
              <div className="seg" role="group" aria-label="Tipo">
                {(
                  [
                    ["emp", "Inhábil de la empresa"],
                    ["lft", "Oficial · LFT"],
                  ] as const
                ).map(([t, l]) => (
                  <button
                    key={t}
                    className={alta.tipo === t ? "on" : ""}
                    type="button"
                    aria-pressed={alta.tipo === t}
                    onClick={() => setAlta({ ...alta, tipo: t })}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
            <div className="fl">
              <span className="lb">Impacto</span>
              <p className="og-p-txt">
                {!alta.fecha
                  ? "Elige una fecha para ver su impacto."
                  : finDeSemana(alta.fecha)
                    ? `Cae en ${DIAS_SEMANA_LARGOS[diaSemana(dia(alta.fecha))]}: no cambia el conteo de días hábiles.`
                    : `${afectados(datos, alta.fecha)} periodos incluyen esta fecha: no se descontará y terminarán un día hábil después.`}
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="pill-btn ghost lg"
              type="button"
              onClick={() => setAlta(null)}
            >
              Cancelar
            </button>
            <button className="pill-btn lg go" type="button" onClick={agregar}>
              Guardar fecha
            </button>
          </div>
        </section>
      )}

      {!datos ? (
        <section className="cf-list" aria-busy="true" aria-label="Cargando">
          {[0, 0.1, 0.2].map((d) => (
            <div
              key={d}
              className="sk cf-sk"
              style={{ animationDelay: `${d}s` }}
            />
          ))}
        </section>
      ) : !lista.length ? (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="e-k">Catálogo</span>
          <h2 className="disp e-t">
            {catalogo.length
              ? "Sin fechas en esta vista"
              : "El catálogo está vacío"}
          </h2>
          <p className="e-p">
            {catalogo.length
              ? "Cambia de pestaña o de año, o agrega una fecha."
              : "Agrega los descansos obligatorios de la LFT y los días inhábiles que otorgue la empresa."}
          </p>
          <button
            className="btn-w"
            type="button"
            onClick={() =>
              setAlta({ fecha: "", nombre: "", tipo: "emp", intento: 0 })
            }
          >
            Agregar fecha
          </button>
        </section>
      ) : (
        <section className="cf-list" aria-label="Fechas del catálogo">
          {lista.map((h, i) => {
            const we = finDeSemana(h.fecha);
            const a = afectados(datos, h.fecha);
            const impacto = we
              ? "Cae en fin de semana · no cambia nada"
              : !a
                ? "Sin periodos en esta fecha"
                : h.activo
                  ? `${a} ${a === 1 ? "periodo se extiende" : "periodos se extienden"} un día por esta fecha`
                  : `${a} ${a === 1 ? "periodo incluye" : "periodos incluyen"} esta fecha`;
            return (
              <article
                key={h.fecha}
                className={`cf-r ${h.tipo}${h.activo ? "" : " off"}${h.fecha < hoy ? " past" : ""}${nueva === h.fecha ? " new" : ""}`}
                style={{
                  animationDelay: `${reducido ? 0 : Math.min(i, 14) * 0.035}s`,
                }}
              >
                <div className="cf-date">
                  <b className="disp num">{Number(h.fecha.slice(8))}</b>
                  <span>{MESES_CORTOS[Number(h.fecha.slice(5, 7)) - 1]}</span>
                </div>
                <div className="cf-t">
                  <b>{h.nombre}</b>
                  <small>
                    {DIAS_SEMANA_LARGOS[diaSemana(dia(h.fecha))]} · {h.base}
                  </small>
                </div>
                <span className={`cf-k ${h.tipo}`}>
                  {h.tipo === "lft" ? "Oficial · LFT" : "Inhábil · empresa"}
                </span>
                <span className={`cf-imp${we ? " we" : a ? " hit" : ""}`}>
                  {impacto}
                </span>
                <button
                  className={`sw${h.activo ? " on" : ""}`}
                  type="button"
                  role="switch"
                  aria-checked={h.activo}
                  aria-label={`${h.activo ? "Desactivar" : "Activar"} ${h.nombre}`}
                  onClick={() => alternar(h)}
                >
                  <i aria-hidden="true" />
                  <span>{h.activo ? "Activo" : "Inactivo"}</span>
                </button>
                <button
                  className="cf-del"
                  type="button"
                  aria-label={`Eliminar ${h.nombre}`}
                  onClick={() => setBorrar(h)}
                >
                  <Trash2 size={16} strokeWidth={2.2} />
                </button>
              </article>
            );
          })}
        </section>
      )}

      {borrar && datos && (
        <ConfirmarEliminar
          dia={borrar}
          afectados={afectados(datos, borrar.fecha)}
          alCancelar={() => setBorrar(null)}
          alDesactivar={() => {
            setBorrar(null);
            void alternar(borrar);
          }}
          alEliminar={() => {
            setBorrar(null);
            void guardar(
              catalogo.filter((x) => x.fecha !== borrar.fecha),
              `${borrar.nombre} eliminado del catálogo`,
            );
          }}
        />
      )}
      {aviso && <Aviso texto={aviso} />}
    </div>
  );
}

interface PropsEliminar {
  readonly dia: DiaInhabil;
  readonly afectados: number;
  readonly alCancelar: () => void;
  readonly alDesactivar: () => void;
  readonly alEliminar: () => void;
}

function ConfirmarEliminar({
  dia: h,
  afectados: a,
  alCancelar,
  alDesactivar,
  alEliminar,
}: PropsEliminar) {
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
            className="cfm rec"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="hd-t"
            ref={caja}
          >
            <span className="cfm-ic" aria-hidden="true" />
            <small>{fechaLarga(h.fecha)}</small>
            <h2 id="hd-t" className="disp">
              ¿Eliminar «{h.nombre}»?
            </h2>
            {h.tipo === "lft" && (
              <p className="cfm-warn">
                Es un descanso obligatorio del Art. 74 de la Ley Federal del
                Trabajo. Si solo no aplica este año, desactívalo en lugar de
                eliminarlo.
              </p>
            )}
            <p>
              <span className="num">{a}</span> periodos y solicitudes incluyen
              esta fecha; al eliminarla contarán un día hábil más. Esta acción
              no se puede deshacer.
            </p>
            <div className="cfm-f">
              <button
                className="pill-btn ghost lg"
                type="button"
                onClick={alCancelar}
              >
                Cancelar
              </button>
              {h.activo && (
                <button
                  className="pill-btn ghost lg"
                  type="button"
                  onClick={alDesactivar}
                >
                  Solo desactivar
                </button>
              )}
              <button
                className="pill-btn lg red"
                type="button"
                onClick={alEliminar}
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      </div>
    </Capa>
  );
}
