import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { Search, X } from "lucide-react";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { useMenosMovimiento } from "../../utilidades/movimiento";
import { DENOMINACIONES, DIRECCIONES } from "../colaboradores/catalogos";
import { MenuFiltro } from "../colaboradores/MenuFiltro";
import { hoyIso, iniciales, nombreCompleto } from "../colaboradores/reglas";
import { colorDe } from "./calendario/VistasCalendario";
import {
  dia,
  etiquetaSemestre,
  fechaCorta,
  fechaMedia,
  finSemestre,
  rango,
  saldo,
  semestre,
} from "./reglas";
import {
  COLUMNAS,
  ESTADOS_VACACIONISTA,
  ORDEN_DESCENDENTE,
  celdaSemestre,
  coincide,
  etiquetaEstado,
  filasVacacionista,
  ordenar,
  textoAntiguedad,
  type CampoFiltro,
  type FilaVacacionista,
  type FiltrosVacacionista,
  type Orden,
  type SaldoSemestre,
} from "./reglasVacacionista";
import { usePrograma, type DatosVacaciones } from "./usePrograma";
import { PanelSaldo } from "./vacacionista/PanelSaldo";
import "../colaboradores/colaboradores.css";
import "./vacaciones.css";

const REGLA =
  "4 periodos al año de 5 días efectivos (dos por semestre; pueden unirse en 10) · 10 días por semestre desde los 6 meses de antigüedad · los días no usados vencen al cerrar cada semestre";

export function Vacacionista() {
  useTituloDocumento("Vacacionista · Vacaciones");
  const { estado, reintentar } = usePrograma();

  if (estado.fase === "cargando")
    return (
      <div
        className="vac flex flex-col gap-4"
        aria-busy="true"
        aria-label="Cargando saldos"
      >
        <section className="vs">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="sk h-[110px] rounded-[26px]" />
          ))}
        </section>
        <section className="vt">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="sk vt-sk"
              style={{ animationDelay: `${i * 0.1}s` }}
            />
          ))}
        </section>
      </div>
    );

  if (estado.fase === "error")
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">No se pudieron cargar los saldos.</h2>
        <p className="e-p">Revisa tu conexión y vuelve a intentarlo.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );

  return <VacacionistaListo datos={estado} />;
}

function Semestre({ s, hoy }: { s: SaldoSemestre; hoy: string }) {
  const c = celdaSemestre(s, hoy);
  return (
    <span className={`c-sem ${c.clase}`}>
      <span>
        <b className="num">{s.derecho ? s.disponibles : "—"}</b>
        {s.derecho > 0 && <small className="num"> / {s.derecho}</small>}
      </span>
      <span className="bk">
        {c.bloques.map((x, i) => (
          <i key={i} className={x.clase} title={x.titulo} />
        ))}
      </span>
      <small>{c.nota}</small>
    </span>
  );
}

function VacacionistaListo({ datos }: { datos: DatosVacaciones }) {
  const hoy = hoyIso(new Date());
  const T = dia(hoy);
  const añoActual = Number(hoy.slice(0, 4));
  const años = [añoActual, añoActual + 1];
  const reducido = useMenosMovimiento();
  const [params, setParams] = useSearchParams();

  const anioParam = Number(params.get("anio"));
  const año = años.includes(anioParam) ? anioParam : añoActual;
  const ordenParam = params.get("orden") ?? "";
  const orden: Orden = COLUMNAS.some(([k]) => k === ordenParam)
    ? (ordenParam as Orden)
    : "nombre";
  const asc = params.get("desc") !== "1";
  const estParam = params.get("est") ?? "";
  const filtros: FiltrosVacacionista = {
    busqueda: params.get("q") ?? "",
    direccion: DIRECCIONES.some((d) => d.id === params.get("dir"))
      ? (params.get("dir") ?? "")
      : "",
    denominacion: (DENOMINACIONES as readonly string[]).includes(
      params.get("den") ?? "",
    )
      ? (params.get("den") ?? "")
      : "",
    estado: ESTADOS_VACACIONISTA.some(([e]) => e && e === estParam)
      ? estParam
      : "",
  };
  const seleccionado = params.get("colaborador") ?? "";

  const filas = useMemo(
    () =>
      filasVacacionista(
        datos.plantilla,
        datos.periodos,
        datos.programa.solicitudes,
        año,
        hoy,
      ),
    [datos, año, hoy],
  );
  const lista = ordenar(
    filas.filter((f) => coincide(f, filtros)),
    orden,
    asc,
  );
  const cuenta = (
    campo: CampoFiltro,
    prueba: (f: FilaVacacionista) => boolean,
  ) => filas.filter((f) => coincide(f, filtros, campo) && prueba(f)).length;
  const elegida = filas.find((f) => f.persona.id === seleccionado);

  function cambiar(c: Record<string, string>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(c)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );
  }
  const ordenarPor = (k: Orden) => {
    const nuevoAsc = orden === k ? !asc : !ORDEN_DESCENDENTE.includes(k);
    cambiar({ orden: k === "nombre" ? "" : k, desc: nuevoAsc ? "" : "1" });
  };
  const filtrando = !!(
    filtros.busqueda ||
    filtros.direccion ||
    filtros.denominacion ||
    filtros.estado
  );

  // Resumen sobre la plantilla completa y el semestre en curso.
  const actual = semestre(hoy);
  const total = { on: 0, pend: 0, sin: 0 };
  for (const f of filas) if (f.estado !== "ok") total[f.estado]++;
  const porVencer = datos.plantilla.reduce(
    (n, c) =>
      n +
      Math.max(
        0,
        saldo(
          c.fechaIngreso,
          actual,
          datos.periodos.filter((p) => p.colaborador === c.id),
          hoy,
        ).disponibles,
      ),
    0,
  );
  const resumen = [
    { cls: "on", n: total.on, l: "De vacaciones hoy" },
    { cls: "pend", n: total.pend, l: "Con cambio en proceso" },
    {
      cls: "sin",
      n: total.sin,
      l: `Sin saldo en el ${etiquetaSemestre(actual)}`,
    },
    {
      cls: "tot",
      n: porVencer,
      l: `Días por vencer el ${fechaCorta(finSemestre(actual))} · no se acumulan`,
    },
  ];
  const conteo = `${lista.length} ${lista.length === 1 ? "colaborador" : "colaboradores"}`;

  return (
    <div className="vac flex flex-col gap-4">
      <section className="vs up d5" aria-label="Resumen de saldos">
        {resumen.map((x) => (
          <div key={x.cls} className={`vs-t ${x.cls}`}>
            <b className="disp num">{x.n.toLocaleString("es-MX")}</b>
            <span>{x.l}</span>
          </div>
        ))}
      </section>

      <section className="c-fbar up d5" aria-label="Buscar y filtrar">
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
              placeholder="Nombre o N.º de empleado…"
              aria-label="Buscar vacacionista"
              value={filtros.busqueda}
              onChange={(e) => cambiar({ q: e.target.value })}
            />
            {filtros.busqueda && (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => cambiar({ q: "" })}
              >
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          <MenuFiltro
            etiqueta="Dirección"
            todas="Todas"
            valor={filtros.direccion}
            total={cuenta("direccion", () => true)}
            opciones={DIRECCIONES.map((d) => ({
              valor: d.id,
              etiqueta: `${d.numero} · ${d.corto}`,
              cantidad: cuenta(
                "direccion",
                (f) => f.persona.direccion === d.id,
              ),
            }))}
            alElegir={(v) => cambiar({ dir: v })}
          />
          <MenuFiltro
            etiqueta="Denominación"
            todas="Todas"
            valor={filtros.denominacion}
            total={cuenta("denominacion", () => true)}
            opciones={DENOMINACIONES.map((d) => ({
              valor: d,
              etiqueta: d,
              cantidad: cuenta(
                "denominacion",
                (f) => f.persona.denominacion === d,
              ),
            }))}
            alElegir={(v) => cambiar({ den: v })}
          />
          <div className="c-seg" role="group" aria-label="Año">
            {años.map((y) => (
              <button
                key={y}
                className={año === y ? "on" : ""}
                type="button"
                aria-pressed={año === y}
                onClick={() =>
                  cambiar({ anio: y === añoActual ? "" : String(y) })
                }
              >
                {y}
              </button>
            ))}
          </div>
        </div>
        <div className="c-frow justify-between">
          <div
            className="dx-st ve-f"
            role="group"
            aria-label="Filtrar por estado"
          >
            {ESTADOS_VACACIONISTA.map(([e, l]) => {
              const on = filtros.estado === e;
              return (
                <button
                  key={e || "all"}
                  className={`${e || "all"}${on ? " on" : ""}`}
                  type="button"
                  aria-pressed={on}
                  onClick={() => cambiar({ est: e })}
                >
                  <i aria-hidden="true" />
                  {l}
                  <em>{cuenta("estado", (f) => !e || f.estado === e)}</em>
                </button>
              );
            })}
          </div>
          <div className="c-crit">
            <span className="dx-count" aria-live="polite">
              {conteo}
            </span>
          </div>
        </div>
      </section>

      <p className="v-rule up d5">
        <i aria-hidden="true" />
        {REGLA}
      </p>

      {!lista.length ? (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="e-k">Vacacionista</span>
          <h2 className="disp e-t">
            {filas.length
              ? "Nadie coincide con la búsqueda"
              : "Todavía no hay colaboradores adscritos"}
          </h2>
          <p className="e-p">
            {filas.length
              ? "Revisa el texto o quita alguno de los filtros."
              : "El listado se llena con el directorio del módulo Colaboradores."}
          </p>
          {filtrando && (
            <button
              className="btn-w"
              type="button"
              onClick={() => cambiar({ q: "", dir: "", den: "", est: "" })}
            >
              Limpiar filtros
            </button>
          )}
        </section>
      ) : (
        <section className="vt" aria-label={conteo}>
          <div className="vt-h">
            {COLUMNAS.map(([k, l]) => {
              const on = orden === k;
              return (
                <button
                  key={k}
                  className={`vt-hc c-${k}${on ? ` on ${asc ? "asc" : "desc"}` : ""}`}
                  type="button"
                  aria-sort={on ? (asc ? "ascending" : "descending") : "none"}
                  onClick={() => ordenarPor(k)}
                >
                  {l}
                  <i aria-hidden="true" />
                </button>
              );
            })}
          </div>
          {lista.map((f, i) => {
            const p = f.persona;
            const dir = DIRECCIONES.find((d) => d.id === p.direccion);
            const { col } = colorDe(p);
            const estado = etiquetaEstado(f.estado, f.sinDerechoAun);
            const enDias = f.proximo ? f.proximo.a - T : 0;
            const disp = (s: SaldoSemestre) =>
              s.derecho ? s.disponibles : "sin derecho";
            return (
              <button
                key={p.id}
                className={`vt-r${seleccionado === p.id ? " sel" : ""}`}
                type="button"
                style={{
                  animationDelay: `${reducido ? 0 : (Math.min(i, 18) * 0.025).toFixed(3)}s`,
                }}
                aria-label={`${nombreCompleto(p)} · Semestre 1: ${disp(f.s1)} · Semestre 2: ${disp(f.s2)} · ${estado}`}
                onClick={() => cambiar({ colaborador: p.id })}
              >
                <span className="c-num num">{p.numero}</span>
                <span className="c-name">
                  <span className="og-av" style={{ background: col }}>
                    {iniciales(p)}
                  </span>
                  <b>{nombreCompleto(p)}</b>
                </span>
                <span className="c-dir">
                  <i style={{ background: col }} />
                  <span>
                    <b className="num">{dir?.numero}</b> · {dir?.corto}
                  </span>
                </span>
                <span className="c-den">{p.denominacion}</span>
                <span className="c-ant">
                  <span>
                    <b className="num">{textoAntiguedad(f.antiguedad)}</b>
                  </span>
                  <small>desde {fechaMedia(p.fechaIngreso)}</small>
                </span>
                <Semestre s={f.s1} hoy={hoy} />
                <Semestre s={f.s2} hoy={hoy} />
                <span className="c-ocu">
                  <b className="num">{f.ocupados}</b>
                  <small className="num">de {f.derecho}</small>
                </span>
                <span className="c-prox">
                  <b>
                    {f.proximo
                      ? rango(f.proximo.inicio, f.proximo.fin)
                      : "Sin programar"}
                  </b>
                  {f.proximo && (
                    <small>
                      en {enDias} {enDias === 1 ? "día" : "días"} ·{" "}
                      {f.proximo.ranura.toLowerCase()}
                    </small>
                  )}
                </span>
                <span className="c-est">
                  <span className={`ve ${f.estado}`}>{estado}</span>
                </span>
              </button>
            );
          })}
        </section>
      )}

      {elegida && (
        <PanelSaldo
          fila={elegida}
          año={año}
          hoy={hoy}
          periodos={datos.periodos}
          licencias={datos.programa.licencias}
          alCerrar={() => cambiar({ colaborador: "" })}
        />
      )}
    </div>
  );
}
