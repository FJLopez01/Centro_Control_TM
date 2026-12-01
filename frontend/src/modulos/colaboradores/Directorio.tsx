import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useYo } from "../../api/auth";
import { useCatalogos, useDirectorio, type FichaColaborador } from "./api";
import { IcoBuscar, IcoDer, IcoFiltro, IcoIzq, IcoMas, IcoPersona } from "./iconos";

const POR_PAGINA = 12;
const FILTROS = ["area", "sede", "den", "est", "tipo", "con", "gen", "rel"] as const;
type Filtro = (typeof FILTROS)[number];
type Alcance = "resp" | "env" | "all";

export const normalizar = (t: string | null | undefined) =>
  String(t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

const corta = (clave: string) => clave.replace(/-.*/, "");

export const nombreCompleto = (c: Pick<FichaColaborador, "nombres" | "apellido_paterno" | "apellido_materno">) =>
  [c.nombres, c.apellido_paterno, c.apellido_materno].filter(Boolean).join(" ").toUpperCase();

/** Etiqueta del vínculo con CGOFP (mismas reglas y textos que el lienzo). */
export function etiquetaVinculo(c: FichaColaborador): { cls: string; txt: string; title: string } {
  const com = c.comision;
  if (c.vinculo === "extcom" && com)
    return { cls: "extcom", txt: `COMISIONADO RECIBIDO · DE ${corta(com.coordinacion_origen)}`, title: `Pertenece a ${corta(com.coordinacion_origen)} · bajo responsabilidad operativa de CGOFP` };
  if (c.vinculo === "env" && com)
    return { cls: "env", txt: `COMISIONADO ENVIADO · A ${corta(com.coordinacion_destino)}`, title: `Pertenece a CGOFP · bajo responsabilidad operativa de ${corta(com.coordinacion_destino)}; se conserva como historial` };
  if (c.vinculo === "propio") return { cls: "propio", txt: "ACTIVO · CGOFP", title: "Personal propio de CGOFP bajo su responsabilidad operativa" };
  if (c.coordinacion_origen === "CGOFP") return { cls: "ext", txt: "BAJA · CGOFP", title: "Registro histórico" };
  const o = corta(c.coordinacion_origen);
  return { cls: "ext", txt: `EXTERNO · ${o} · SIN COMISIÓN`, title: `Pertenece a ${o} · sin comisión vigente` };
}

const CLASE_ESTATUS = { Activo: "act", Baja: "baja", Comisionado: "com" } as const;

function enAlcance(c: FichaColaborador, alcance: Alcance) {
  if (alcance === "all") return true;
  return alcance === "env" ? c.vinculo === "env" : c.bajo_responsabilidad;
}

export default function Directorio() {
  const { data: yo } = useYo();
  const directorio = useDirectorio();
  const catalogos = useCatalogos();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const q = params.get("q") ?? "";
  const alcance = (params.get("alcance") as Alcance) || "resp";
  const fl = Object.fromEntries(FILTROS.map((k) => [k, params.get(k) ?? ""])) as Record<Filtro, string>;
  const paginaPedida = Math.max(1, Number(params.get("pagina")) || 1);

  const cambiar = (cambios: Record<string, string>, reiniciarPagina = true) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    if (reiniciarPagina) p.delete("pagina");
    setParams(p, { replace: true });
  };

  const registros = directorio.data ?? [];
  const cat = catalogos.data;
  const colores = useMemo(() => Object.fromEntries((cat?.denominaciones ?? []).map((d) => [d.clave, d.color ?? "#EEF0F2"])), [cat]);

  const conteo = useMemo(
    () => ({
      resp: registros.filter((r) => r.bajo_responsabilidad).length,
      env: registros.filter((r) => r.vinculo === "env").length,
      all: registros.length,
    }),
    [registros],
  );

  const lista = useMemo(() => {
    const qn = normalizar(q.trim());
    return registros.filter(
      (r) =>
        enAlcance(r, alcance) &&
        (!fl.area || r.direccion === fl.area) &&
        (!fl.sede || r.sede === fl.sede) &&
        (!fl.den || r.denominacion === fl.den) &&
        (!fl.est || r.estatus === fl.est) &&
        (!fl.tipo || r.tipo_personal === fl.tipo) &&
        (!fl.con || r.tipo_contrato === fl.con) &&
        (!fl.gen || r.genero === fl.gen) &&
        (!fl.rel || r.vinculo === fl.rel) &&
        (!qn ||
          [r.num_empleado, r.nombres, r.apellido_paterno, r.apellido_materno, r.denominacion, `${r.nombres} ${r.apellido_paterno} ${r.apellido_materno ?? ""}`].some((x) =>
            normalizar(x).includes(qn),
          )),
    );
  }, [registros, alcance, q, fl.area, fl.sede, fl.den, fl.est, fl.tipo, fl.con, fl.gen, fl.rel]);

  const paginas = Math.max(1, Math.ceil(lista.length / POR_PAGINA));
  const pagina = Math.min(paginaPedida, paginas);
  const fichas = lista.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const sinFiltros = FILTROS.every((k) => !fl[k]);
  const textoResultado =
    lista.length === conteo[alcance] && !q
      ? `Mostrando ${fichas.length} de ${lista.length} fichas · página ${pagina} de ${paginas}`
      : `${lista.length} coincidencias de ${conteo[alcance]} · página ${pagina} de ${paginas}`;
  const irPagina = (n: number) => cambiar({ pagina: n > 1 ? String(n) : "" }, false);
  const puedeCapturar = (yo?.permisos.colaboradores ?? []).includes("capturar");

  const sel = (k: Filtro, etiqueta: string, opciones: Array<[string, string]>, todos: string, grow?: number) => (
    <select
      className={`fsel ${fl[k] ? "act" : ""}`}
      aria-label={etiqueta}
      value={fl[k]}
      onChange={(e) => cambiar({ [k]: e.target.value })}
      style={grow ? { flexGrow: grow } : undefined}
    >
      <option value="">{todos}</option>
      {opciones.map(([v, t]) => (
        <option key={v} value={v}>
          {t}
        </option>
      ))}
    </select>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
          <nav aria-label="Ruta de navegación" style={{ display: "flex", gap: 6, fontSize: 12, color: "#6B6B6E" }}>
            <Link to="/" style={{ color: "#3F3F41", textDecoration: "none" }}>
              Inicio
            </Link>
            <span aria-hidden="true">›</span>
            <span>Colaboradores</span>
            <span aria-hidden="true">›</span>
            <span aria-current="page" style={{ color: "#171717", fontWeight: 500 }}>
              Directorio
            </span>
          </nav>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
            <h1 style={{ margin: 0, fontSize: 26, lineHeight: "32px", fontWeight: 700, letterSpacing: ".02em", whiteSpace: "nowrap" }}>DIRECTORIO DE COLABORADORES</h1>
            <span
              className="num"
              title="Activos propios + comisionados recibidos. Los comisionados enviados no se cuentan."
              style={{ fontSize: 13, fontWeight: 600, color: "#1E5B4F", background: "#E5EFEC", borderRadius: 999, padding: "3px 10px", whiteSpace: "nowrap" }}
            >
              {conteo.resp} bajo responsabilidad de CGOFP
            </span>
          </div>
          <span style={{ fontSize: 14, color: "#3F3F41" }}>
            Consulta y administración del personal adscrito a la Coordinación General de Operación Ferroviaria de Pasajeros.
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
          <label className="search">
            <IcoBuscar tam={16} trazo={2} />
            <input
              type="text"
              aria-label="Buscar colaborador"
              placeholder="N.º de empleado, nombre, apellidos o denominación"
              value={q}
              onChange={(e) => cambiar({ q: e.target.value })}
            />
          </label>
          {puedeCapturar && (
            <button type="button" className="btn-p" disabled title="El alta de colaboradores llega en la siguiente entrega">
              <IcoMas tam={16} trazo={2.25} />
              AGREGAR NUEVO COLABORADOR
            </button>
          )}
        </div>
      </div>

      <section className="card" aria-label="Filtros" style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: "8px 12px" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, letterSpacing: ".06em", color: "#1E5B4F", flexShrink: 0 }}>
          <IcoFiltro tam={15} trazo={2} />
          FILTROS
        </span>
        {sel("area", "Dirección", (cat?.direcciones ?? []).map((d) => [d.clave, d.nombre_corto ?? d.nombre ?? d.clave]), "Dirección: todas", 1.6)}
        {sel("sede", "Sede", (cat?.sedes ?? []).map((s) => [s.clave, s.nombre ?? s.clave]), "Sede: todas")}
        {sel("den", "Denominación", (cat?.denominaciones ?? []).map((d) => [d.clave, d.nombre ?? d.clave]), "Denominación: todas")}
        {sel("est", "Estatus", [["Activo", "Activo"], ["Baja", "Baja"], ["Comisionado", "Comisionado"]], "Estatus: todos")}
        {sel("tipo", "Tipo de personal", [["Militar", "Militar"], ["Civil", "Civil"]], "Tipo: todos")}
        {sel("con", "Tipo de contrato", [["Estructural", "Estructural"], ["Eventual", "Eventual"]], "Contrato: todos")}
        {sel("gen", "Género", [["M", "Masculino"], ["F", "Femenino"]], "Género: todos")}
        {sel(
          "rel",
          "Vínculo con CGOFP",
          [["propio", "Activo · propio CGOFP"], ["extcom", "Comisionado recibido"], ["env", "Comisionado enviado"], ["ext", "Externo sin comisión / baja"]],
          "Vínculo: todos",
          1.2,
        )}
        <button type="button" className="btn-s" style={{ height: 36 }} disabled={sinFiltros} onClick={() => cambiar(Object.fromEntries(FILTROS.map((k) => [k, ""])))}>
          Limpiar
        </button>
      </section>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 13, color: "#3F3F41" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
          <span className="sg" role="group" aria-label="Alcance del directorio">
            {(
              [
                ["resp", "Bajo responsabilidad CGOFP"],
                ["env", "Enviados · historial"],
                ["all", "Todos"],
              ] as Array<[Alcance, string]>
            ).map(([k, t]) => (
              <button key={k} type="button" className={alcance === k ? "on" : ""} aria-pressed={alcance === k} onClick={() => cambiar({ alcance: k === "resp" ? "" : k })}>
                {t} · {conteo[k]}
              </button>
            ))}
          </span>
          {directorio.data && <span className="num">{textoResultado}</span>}
        </span>
      </div>

      {directorio.isPending && (
        <div className="card">
          <div className="empty" role="status">
            <strong>Cargando directorio…</strong>
          </div>
        </div>
      )}
      {directorio.isError && (
        <div className="card">
          <div className="empty" role="alert">
            <strong>No se pudo cargar el directorio</strong>
            <span>{directorio.error.message}</span>
            <button type="button" className="btn-s" onClick={() => directorio.refetch()}>
              Reintentar
            </button>
          </div>
        </div>
      )}

      {directorio.data && fichas.length > 0 && (
        <div className="grid">
          {fichas.map((c) => {
            const full = nombreCompleto(c);
            const rel = etiquetaVinculo(c);
            const den = c.denominacion ?? "SIN DENOMINACIÓN";
            return (
              <button
                key={c.id}
                type="button"
                className={`ficha ${c.estatus === "Baja" ? "isbaja" : ""}`}
                onClick={() => navigate(`/colaboradores/directorio/${c.id}`)}
                aria-label={`Abrir perfil de ${full}, ${den}, estatus ${c.estatus}`}
              >
                <span className="fb dn" style={{ ["--dc" as string]: (c.denominacion && colores[c.denominacion]) || "#EEF0F2" }}>
                  <span className="fo">DENOMINACIÓN</span>
                  <span className="fd">{den}</span>
                </span>
                <span className="fp">
                  <span className="fnum">N.º {c.num_empleado}</span>
                  <span className="frame">
                    <span className="ph">
                      <IcoPersona tam={54} trazo={1.2} />
                      FOTOGRAFÍA
                    </span>
                    <span className="ini">
                      {(c.nombres[0] ?? "") + (c.apellido_paterno[0] ?? "")}
                    </span>
                  </span>
                </span>
                <span className="fn">{full}</span>
                <span className="relrow">
                  <span className={`rel ${rel.cls}`} title={rel.title}>
                    {rel.txt}
                  </span>
                  {c.comision && !c.comision.fecha_fin && c.vinculo !== "propio" && c.vinculo !== "ext" && (
                    <span className="rel indef" title="Comisión sin fecha de término">
                      INDEFINIDO
                    </span>
                  )}
                </span>
                <span className="fi">
                  <span className="k">Dirección</span>
                  <span className="v" title={c.direccion_texto}>
                    {c.direccion_texto}
                  </span>
                  <span className="k">Puesto</span>
                  <span className="v">{c.puesto || "—"}</span>
                </span>
                <span className="ff">
                  <span className={`st ${CLASE_ESTATUS[c.estatus]}`}>{c.estatus.toUpperCase()}</span>
                  <span className="sede" title="Sede">
                    {c.sede || "—"}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {directorio.data && fichas.length === 0 && (
        <div className="card">
          <div className="empty">
            <span className="ei">
              <IcoBuscar tam={22} />
            </span>
            <strong>Sin colaboradores para la búsqueda o filtros</strong>
            <span>Revisa el término de búsqueda o limpia los filtros.</span>
            <button type="button" className="btn-s" onClick={() => setParams(new URLSearchParams(alcance === "resp" ? {} : { alcance }), { replace: true })}>
              Limpiar búsqueda y filtros
            </button>
          </div>
        </div>
      )}

      {directorio.data && paginas > 1 && (
        <nav aria-label="Paginación" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 4, padding: "4px 0 8px" }}>
          <button type="button" className="pg ar" aria-label="Página anterior" disabled={pagina === 1} onClick={() => irPagina(pagina - 1)}>
            <IcoIzq tam={16} trazo={2} />
          </button>
          {Array.from({ length: paginas }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`pg ${n === pagina ? "on" : ""}`} aria-current={n === pagina ? "page" : undefined} onClick={() => irPagina(n)}>
              {n}
            </button>
          ))}
          <button type="button" className="pg ar" aria-label="Página siguiente" disabled={pagina === paginas} onClick={() => irPagina(pagina + 1)}>
            <IcoDer tam={16} trazo={2} />
          </button>
          <span className="num" style={{ marginLeft: 12, fontSize: 12, color: "#6B6B6E" }}>
            12 fichas por página
          </span>
        </nav>
      )}
    </div>
  );
}
