import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  BellRing,
  Briefcase,
  CalendarClock,
  Check,
  CircleAlert,
  FilePen,
  Search,
  Stethoscope,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { DIRECCIONES, SEDES } from "../colaboradores/catalogos";
import { MenuFiltro } from "../colaboradores/MenuFiltro";
import { hoyIso, iniciales, nombreCompleto } from "../colaboradores/reglas";
import {
  dia,
  fechaCorta,
  fechaMedia,
  habiles,
  iso,
  MESES,
  MESES_CORTOS,
  rango,
} from "../vacaciones/reglas";
import { coincide, cuando, diasNaturales, paginasPdf, tamaño } from "./reglas";
import { TIPO, TIPOS, type Incidencia, type TipoIncidencia } from "./tipos";
import { useIncidencias, type DatosModulo } from "./useIncidencias";
import { descargarPdf, Visor } from "./Visor";
import "../colaboradores/colaboradores.css";
import "./incidencias.css";

export const ICONO: Readonly<Record<TipoIncidencia, LucideIcon>> = {
  avi: BellRing,
  ofc: Briefcase,
  lor: CalendarClock,
  lmd: Stethoscope,
  amo: TriangleAlert,
  act: FilePen,
};
const POR_PAGINA = 24;
type Fechas = "" | "mes" | "90" | "sem" | "custom";
const fechaValida = (f: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(f) && iso(dia(f)) === f;

export function Bitacora() {
  useTituloDocumento("Bitácora · Incidencias");
  const { estado, reintentar } = useIncidencias();
  if (estado.fase === "error")
    return (
      <section className="inc empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">No se pudo cargar la bitácora.</h2>
        <p className="e-p">Vuelve a intentarlo en unos segundos.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );
  if (estado.fase === "cargando")
    return (
      <div className="inc" aria-busy="true" aria-label="Cargando bitácora">
        <div className="sk-list">
          <div className="sk sk-h" />
          {[46, 38, 52, 42].map((w, i) => (
            <div
              key={w}
              className="sk sk-r"
              style={{ animationDelay: `${i * 0.1}s` }}
            >
              <div className="sk-in">
                <i style={{ width: `${w}%` }} />
                <i style={{ width: `${w + 20}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  return <Lista datos={estado} />;
}

function Lista({ datos }: { datos: DatosModulo }) {
  const hoy = hoyIso(new Date());
  const [busqueda, setBusqueda] = useState("");
  const [tipos, setTipos] = useState<ReadonlySet<TipoIncidencia>>(new Set());
  const [direccion, setDireccion] = useState("");
  const [sede, setSede] = useState("");
  const [fechas, setFechas] = useState<Fechas>("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [visor, setVisor] = useState<{
    id: string;
    deBitacora: boolean;
  } | null>(null);
  const { incidencias, personas, avisos } = datos;
  const persona = (r: Incidencia) => personas.get(r.colaborador);

  const semestre =
    hoy.slice(5, 7) <= "06"
      ? ([`${hoy.slice(0, 4)}-01-01`, `${hoy.slice(0, 4)}-06-30`] as const)
      : ([`${hoy.slice(0, 4)}-07-01`, `${hoy.slice(0, 4)}-12-31`] as const);
  const periodo: readonly [string, string] | null =
    fechas === "mes"
      ? [`${hoy.slice(0, 8)}01`, hoy]
      : fechas === "90"
        ? [iso(dia(hoy) - 90), hoy]
        : fechas === "sem"
          ? semestre
          : fechas === "custom"
            ? [
                fechaValida(desde) ? desde : "0000-00-00",
                fechaValida(hasta) ? hasta : "9999-12-31",
              ]
            : null;
  const errorRango =
    fechas === "custom" &&
    fechaValida(desde) &&
    fechaValida(hasta) &&
    hasta < desde;

  /** Todos los filtros salvo el de tipo: así las tarjetas de tipo cuentan lo que mostrarían. */
  const base = incidencias
    .filter((r) => {
      const p = persona(r);
      return (
        (!direccion || p?.direccion === direccion) &&
        (!sede || p?.sede === sede) &&
        (!periodo || !(r.fin < periodo[0] || r.inicio > periodo[1])) &&
        coincide(r, p, busqueda)
      );
    })
    .sort(
      (a, b) =>
        b.registro.localeCompare(a.registro) ||
        Number(b.id.slice(1)) - Number(a.id.slice(1)),
    );
  const lista = tipos.size ? base.filter((r) => tipos.has(r.tipo)) : base;
  const pendientes = avisos.filter((a) => a.estado === "env").length;
  const fuera = incidencias.filter(
    (r) =>
      (r.tipo === "lmd" || r.tipo === "lor" || r.tipo === "ofc") &&
      r.inicio <= hoy &&
      r.fin >= hoy,
  );

  const reiniciar = () => setLimite(POR_PAGINA);
  const alternarTipo = (t: TipoIncidencia) => {
    const s = new Set(tipos);
    if (!s.delete(t)) s.add(t);
    setTipos(s);
    reiniciar();
  };
  const limpiar = () => {
    setBusqueda("");
    setTipos(new Set());
    setDireccion("");
    setSede("");
    setFechas("");
    setDesde("");
    setHasta("");
    reiniciar();
  };
  const fechaChip = (f: string) => (fechaValida(f) ? fechaMedia(f) : "…");
  const chips = [
    ...(busqueda
      ? [{ k: "Búsqueda", l: `«${busqueda}»`, quitar: () => setBusqueda("") }]
      : []),
    ...TIPOS.filter((t) => tipos.has(t.id)).map((t) => ({
      k: "Tipo",
      l: t.plural,
      quitar: () => alternarTipo(t.id),
    })),
    ...(direccion
      ? [
          {
            k: "Dirección",
            l: DIRECCIONES.find((d) => d.id === direccion)?.corto ?? "",
            quitar: () => setDireccion(""),
          },
        ]
      : []),
    ...(sede ? [{ k: "Sede", l: sede, quitar: () => setSede("") }] : []),
    ...(periodo
      ? [
          {
            k: "Fechas",
            l:
              fechas === "custom"
                ? `${fechaChip(desde)} – ${fechaChip(hasta)}`
                : rango(periodo[0], periodo[1]),
            quitar: () => setFechas(""),
          },
        ]
      : []),
  ];
  const cuenta = (f: (r: Incidencia) => boolean) =>
    incidencias.filter(f).length;

  const visibles = lista.slice(0, limite);
  const grupos: { mes: string; filas: Incidencia[] }[] = [];
  for (const r of visibles) {
    const m = r.registro.slice(0, 7);
    const g = grupos.at(-1);
    if (g?.mes === m) g.filas.push(r);
    else grupos.push({ mes: m, filas: [r] });
  }
  const abierto = visor && datos.incidencias.find((x) => x.id === visor.id);
  const listaVisor = !abierto
    ? []
    : visor.deBitacora
      ? lista
      : incidencias
          .filter((x) => x.colaborador === abierto.colaborador)
          .sort((a, b) => b.inicio.localeCompare(a.inicio));
  const personaVisor = abierto && persona(abierto);
  const descargar = (r: Incidencia) => {
    const p = persona(r);
    if (p) descargarPdf(r, p);
  };

  return (
    <div className="inc flex flex-col gap-4">
      <div
        className="tf"
        role="group"
        aria-label="Filtrar por tipo de incidencia"
      >
        {TIPOS.map((t, i) => {
          const n = base.filter((r) => r.tipo === t.id).length;
          const on = tipos.has(t.id);
          const Icono = ICONO[t.id];
          return (
            <button
              key={t.id}
              className={`tf-i${on ? " on" : ""}${tipos.size && !on ? " dim" : ""}${n ? "" : " zero"}`}
              type="button"
              aria-pressed={on}
              onClick={() => alternarTipo(t.id)}
              style={
                {
                  "--c": t.color,
                  "--t": t.tinte,
                  animationDelay: `${(0.05 * i + 0.1).toFixed(2)}s`,
                } as CSSProperties
              }
            >
              <span className="tf-tab" aria-hidden="true">
                {t.sigla}
              </span>
              <span className="tf-ic" aria-hidden="true">
                <Icono size={20} strokeWidth={2.2} />
              </span>
              <span className="tf-n num">{n}</span>
              <span className="tf-l">{t.plural}</span>
              <span className="tf-bar" aria-hidden="true">
                <i
                  style={{
                    width: base.length
                      ? `${Math.round((n * 100) / base.length)}%`
                      : "0%",
                  }}
                />
              </span>
              <span className="tf-ck" aria-hidden="true">
                <Check size={12} strokeWidth={3} />
              </span>
            </button>
          );
        })}
      </div>

      <div className="c-fbar">
        <div className="c-frow">
          <label className="dx-q">
            <Search
              size={18}
              strokeWidth={2.2}
              color="#5E5A63"
              aria-hidden="true"
            />
            <input
              type="search"
              placeholder="Buscar por nombre, N.º o folio…"
              aria-label="Buscar en la bitácora"
              value={busqueda}
              onChange={(e) => {
                setBusqueda(e.target.value);
                reiniciar();
              }}
            />
          </label>
          <MenuFiltro
            etiqueta="Dirección"
            todas="Todas"
            valor={direccion}
            total={incidencias.length}
            opciones={DIRECCIONES.map((d) => ({
              valor: d.id,
              etiqueta: d.corto,
              cantidad: cuenta((r) => persona(r)?.direccion === d.id),
            }))}
            alElegir={(v) => {
              setDireccion(v);
              reiniciar();
            }}
          />
          <MenuFiltro
            etiqueta="Sede"
            todas="Todas"
            valor={sede}
            total={incidencias.length}
            opciones={SEDES.map((s) => ({
              valor: s,
              etiqueta: s,
              cantidad: cuenta((r) => persona(r)?.sede === s),
            }))}
            alElegir={(v) => {
              setSede(v);
              reiniciar();
            }}
          />
          <MenuFiltro
            etiqueta="Fechas"
            todas={`Todo ${hoy.slice(0, 4)}`}
            valor={fechas}
            total={incidencias.length}
            opciones={(
              [
                [
                  "mes",
                  `${MESES[Number(hoy.slice(5, 7)) - 1]} ${hoy.slice(0, 4)}`,
                ],
                ["90", "Últimos 90 días"],
                [
                  "sem",
                  `Semestre ${semestre[0].slice(5, 7) === "01" ? 1 : 2} · ${MESES_CORTOS[Number(semestre[0].slice(5, 7)) - 1]}–${MESES_CORTOS[Number(semestre[1].slice(5, 7)) - 1]}`,
                ],
                ["custom", "Rango personalizado…"],
              ] as const
            ).map(([valor, etiqueta]) => ({
              valor,
              etiqueta,
              cantidad: periodoCuenta(incidencias, valor, hoy, semestre),
            }))}
            alElegir={(v) => {
              setFechas(v as Fechas);
              reiniciar();
            }}
          />
          {fechas === "custom" && (
            <div className="rg-c">
              <label>
                <small>Desde</small>
                <input
                  className="in"
                  type="date"
                  value={desde}
                  onChange={(e) => setDesde(e.target.value)}
                  aria-label="Desde"
                  aria-invalid={errorRango}
                />
              </label>
              <label>
                <small>Hasta</small>
                <input
                  className="in"
                  type="date"
                  value={hasta}
                  onChange={(e) => setHasta(e.target.value)}
                  aria-label="Hasta"
                  aria-invalid={errorRango}
                />
              </label>
            </div>
          )}
        </div>
        <div className="c-crit" aria-live="polite">
          <span className="dx-count num">
            {lista.length} {lista.length === 1 ? "registro" : "registros"}{" "}
            {chips.length ? "con estos criterios" : "en la bitácora"}
          </span>
          {errorRango && (
            <span className="fe">La fecha final es anterior a la inicial.</span>
          )}
          {chips.map((c) => (
            <span key={c.k + c.l} className="chip x">
              <small>{c.k}</small>
              {c.l}
              <button
                type="button"
                aria-label={`Quitar filtro ${c.k} ${c.l}`}
                onClick={c.quitar}
              >
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </span>
          ))}
          {chips.length > 0 && (
            <button className="c-clear" type="button" onClick={limpiar}>
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      <div className="bento">
        <section className="s8 bl" aria-label="Bitácora de incidencias">
          {lista.length > 0 ? (
            <>
              {grupos.map((g) => {
                const n = lista.filter((r) =>
                  r.registro.startsWith(g.mes),
                ).length;
                return (
                  <div key={g.mes} className="bg">
                    <div className="bg-h">
                      <span className="disp">
                        {MESES[Number(g.mes.slice(5)) - 1]!.replace(/^./, (c) =>
                          c.toUpperCase(),
                        )}{" "}
                        {g.mes.slice(0, 4)}
                      </span>
                      <i aria-hidden="true" />
                      <em>
                        {n} {n === 1 ? "registro" : "registros"}
                      </em>
                    </div>
                    {g.filas.map((r, i) => (
                      <Fila
                        key={r.id}
                        r={r}
                        datos={datos}
                        retraso={Math.min(i, 14) * 0.035}
                        actual={visor?.id === r.id}
                        alAbrir={() => setVisor({ id: r.id, deBitacora: true })}
                      />
                    ))}
                  </div>
                );
              })}
              {lista.length > limite && (
                <button
                  className="more"
                  type="button"
                  onClick={() => setLimite((l) => l + POR_PAGINA)}
                >
                  Mostrar {Math.min(POR_PAGINA, lista.length - limite)} más ·
                  quedan {lista.length - limite}
                </button>
              )}
            </>
          ) : incidencias.length ? (
            <div className="nm">
              <span className="nm-ic" aria-hidden="true">
                <Search size={26} strokeWidth={2.2} />
              </span>
              <span
                className="disp"
                style={{
                  fontSize: 28,
                  fontWeight: 700,
                  letterSpacing: "-.02em",
                }}
              >
                Sin coincidencias
              </span>
              <p>
                Ningún registro cumple con la búsqueda y los filtros. Ajusta los
                criterios o límpialos para ver toda la bitácora.
              </p>
              <button className="pill-btn lg" type="button" onClick={limpiar}>
                Limpiar filtros
              </button>
            </div>
          ) : (
            <div className="empty">
              <span className="ew" aria-hidden="true">
                PDF
              </span>
              <span className="e-k">Bitácora vacía</span>
              <span className="disp e-t">
                Aún no hay incidencias registradas
              </span>
              <p className="e-p">
                Cada registro se acompaña de su documento en .PDF y aparecerá
                aquí, ordenado por fecha de registro.
              </p>
            </div>
          )}
        </section>

        <aside className="s4 pz" aria-label="Pulso del expediente">
          <div className="tile pz-t">
            <div className="t-h">
              <div>
                <h2>Pulso del expediente</h2>
                <p>Según los filtros activos</p>
              </div>
              <span className="t-tag">
                {lista.length ? "100%" : "—"} con PDF
              </span>
            </div>
            <div className="pz-n">
              <b className="num">{lista.length}</b>
              <span>
                {lista.length === 1 ? "registro con PDF" : "registros con PDF"}
              </span>
            </div>
            <div
              className="pz-bar"
              role="img"
              aria-label="Distribución por tipo"
            >
              {TIPOS.map((t) => {
                const n = lista.filter((r) => r.tipo === t.id).length;
                return (
                  <i
                    key={t.id}
                    style={{
                      width: lista.length
                        ? `${((n * 100) / lista.length).toFixed(2)}%`
                        : "0%",
                      background: t.color,
                    }}
                    title={`${t.plural}: ${n}`}
                  />
                );
              })}
            </div>
            <ul className="pz-lg">
              {TIPOS.map((t) => (
                <li key={t.id}>
                  <i style={{ background: t.color }} />
                  {t.corto}
                  <em className="num">
                    {lista.filter((r) => r.tipo === t.id).length}
                  </em>
                </li>
              ))}
            </ul>
          </div>
          {pendientes > 0 && (
            <Link className="pz-al" to="/incidencias/avisos">
              <span className="pz-al-ic" aria-hidden="true">
                <CircleAlert size={20} strokeWidth={2.4} />
                <i />
              </span>
              <span>
                <b className="num">{pendientes}</b>{" "}
                {pendientes === 1
                  ? "licencia médica se cruza con vacaciones programadas"
                  : "licencias médicas se cruzan con vacaciones programadas"}
                <small>
                  Ver avisos enviados{" "}
                  <ArrowRight
                    size={12}
                    strokeWidth={2.6}
                    aria-hidden="true"
                    style={{ display: "inline" }}
                  />
                </small>
              </span>
            </Link>
          )}
          <div className="tile">
            <div className="t-h">
              <div>
                <h2>Fuera hoy</h2>
                <p>
                  <b className="num">{fuera.length}</b>{" "}
                  {fuera.length === 1
                    ? "persona fuera hoy por licencia o comisión"
                    : "personas fuera hoy por licencia o comisión"}
                </p>
              </div>
            </div>
            {fuera.length ? (
              <div className="pz-ls">
                {fuera.slice(0, 5).map((r) => {
                  const p = persona(r);
                  if (!p) return null;
                  return (
                    <button
                      key={r.id}
                      className="pz-p"
                      type="button"
                      onClick={() => setVisor({ id: r.id, deBitacora: false })}
                      style={
                        {
                          "--c": TIPO[r.tipo].color,
                          "--t": TIPO[r.tipo].tinte,
                        } as CSSProperties
                      }
                    >
                      <span className="av">{iniciales(p)}</span>
                      <span>
                        <b>
                          {p.nombre} {p.apellidoPaterno}
                        </b>
                        <small>
                          {TIPO[r.tipo].corto} · hasta el {fechaCorta(r.fin)}
                        </small>
                      </span>
                      <i>{TIPO[r.tipo].sigla}</i>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="pz-vacio">
                Nadie está fuera hoy por licencia o comisión.
              </p>
            )}
          </div>
        </aside>
      </div>

      {abierto && personaVisor && (
        <Visor
          id={abierto.id}
          lista={listaVisor}
          contexto={
            visor.deBitacora
              ? "en la bitácora filtrada"
              : `del expediente de ${personaVisor.nombre} ${personaVisor.apellidoPaterno}`
          }
          datos={datos}
          alCambiar={(id) => setVisor({ id, deBitacora: visor.deBitacora })}
          alCerrar={() => setVisor(null)}
          alDescargar={descargar}
        />
      )}
    </div>
  );
}

function periodoCuenta(
  lista: readonly Incidencia[],
  f: Fechas,
  hoy: string,
  semestre: readonly [string, string],
): number {
  const r =
    f === "mes"
      ? [`${hoy.slice(0, 8)}01`, hoy]
      : f === "90"
        ? [iso(dia(hoy) - 90), hoy]
        : f === "sem"
          ? semestre
          : null;
  return r
    ? lista.filter((x) => !(x.fin < r[0]! || x.inicio > r[1]!)).length
    : lista.length;
}

interface PropsFila {
  readonly r: Incidencia;
  readonly datos: DatosModulo;
  readonly retraso: number;
  readonly actual: boolean;
  readonly alAbrir: () => void;
}

function Fila({ r, datos, retraso, actual, alAbrir }: PropsFila) {
  const p = datos.personas.get(r.colaborador);
  if (!p) return null;
  const T = TIPO[r.tipo];
  const av = datos.avisos.find((a) => a.incidencia === r.id);
  const n = diasNaturales(r.inicio, r.fin);
  const d = DIRECCIONES.find((x) => x.id === p.direccion);
  return (
    <button
      className={`rw${actual ? " cur" : ""}`}
      type="button"
      onClick={alAbrir}
      aria-label={`Abrir ${T.nombre} ${r.folio} de ${nombreCompleto(p)}`}
      style={
        {
          "--c": T.color,
          "--t": T.tinte,
          animationDelay: `${retraso}s`,
        } as CSSProperties
      }
    >
      <span className="rw-d" aria-hidden="true">
        <b className="num">{r.inicio.slice(8)}</b>
        <small>{MESES_CORTOS[Number(r.inicio.slice(5, 7)) - 1]}</small>
      </span>
      <span className="rw-m">
        <span className="rw-top">
          <span className="tp">
            <i>{T.sigla}</i>
            {T.nombre}
          </span>
          <span className="rw-f">{r.folio}</span>
        </span>
        <span className="rw-n">{nombreCompleto(p)}</span>
        <span className="rw-meta">
          N.º {p.numero} · {d?.corto} · {p.sede} · {p.denominacion}
        </span>
        {av && (
          <span className="rw-av">
            <CircleAlert size={13} strokeWidth={2.6} aria-hidden="true" />
            {av.estado === "env"
              ? "Cruce con vacaciones · aviso enviado"
              : "Cruce con vacaciones · reprogramado"}
          </span>
        )}
      </span>
      <span className="rw-w">
        <b>{cuando(r)}</b>
        {T.rango && (
          <small>
            {n} {n === 1 ? "día" : "días"}
            {r.tipo === "ofc" &&
              ` · ${habiles(r.inicio, r.fin, datos.inhabiles)} hábiles`}
          </small>
        )}
        <small>{r.subtipo}</small>
      </span>
      <span className="pdf" aria-hidden="true">
        <span className="pdf-ic">
          <i />
          PDF
        </span>
        <span className="pdf-l">
          <b>Adjunto</b>
          <small>
            {paginasPdf(r.pdf.paginas)} · {tamaño(r.pdf.kb)}
          </small>
        </span>
      </span>
      <span className="rw-go" aria-hidden="true">
        <ArrowRight size={16} strokeWidth={2.4} />
      </span>
    </button>
  );
}
