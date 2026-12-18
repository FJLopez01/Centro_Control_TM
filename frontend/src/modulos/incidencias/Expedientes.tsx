import { useState, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router";
import { FileText, Plus, Search } from "lucide-react";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { DIRECCIONES } from "../colaboradores/catalogos";
import {
  hoyIso,
  iniciales,
  nombreCompleto,
  normalizar,
} from "../colaboradores/reglas";
import { MESES, plantillaVacaciones, rango } from "../vacaciones/reglas";
import { ConIncidencias } from "./ConIncidencias";
import { cuando, diasNaturales, paginasPdf, tamaño } from "./reglas";
import { TIPO, TIPOS, type Incidencia } from "./tipos";
import { RegistroIncidencia } from "./RegistroIncidencia";
import type { DatosModulo } from "./useIncidencias";
import { descargarPdf, Visor } from "./Visor";

export function Expedientes() {
  useTituloDocumento("Expedientes · Incidencias");
  return (
    <ConIncidencias que="los expedientes">
      {(datos, recargar) => (
        <Expediente datos={datos} alRegistrar={recargar} />
      )}
    </ConIncidencias>
  );
}

const mes = (m: string) =>
  `${MESES[Number(m.slice(5)) - 1]!.replace(/^./, (c) => c.toUpperCase())} ${m.slice(0, 4)}`;

function Expediente({
  datos,
  alRegistrar,
}: {
  datos: DatosModulo;
  alRegistrar: () => void;
}) {
  const hoy = hoyIso(new Date());
  const [registro, setRegistro] = useState(false);
  const [params, setParams] = useSearchParams();
  const [busqueda, setBusqueda] = useState("");
  const [visor, setVisor] = useState<string | null>(null);
  const { incidencias, personas, avisos, periodos } = datos;

  const cuenta = new Map<string, number>();
  for (const r of incidencias)
    cuenta.set(r.colaborador, (cuenta.get(r.colaborador) ?? 0) + 1);
  const n = (id: string) => cuenta.get(id) ?? 0;
  const q = normalizar(busqueda.trim());
  const gente = plantillaVacaciones([...personas.values()])
    .filter(
      (p) =>
        !q ||
        q
          .split(/\s+/)
          .every((w) =>
            normalizar(`${nombreCompleto(p)} ${p.numero}`).includes(w),
          ),
    )
    .sort(
      (a, b) =>
        n(b.id) - n(a.id) || nombreCompleto(a).localeCompare(nombreCompleto(b)),
    );
  const p =
    personas.get(params.get("colaborador") ?? "") ??
    gente[0] ??
    plantillaVacaciones([...personas.values()])[0];
  if (!p) return null;

  const elegir = (id: string) =>
    setParams({ colaborador: id }, { replace: true });
  const propias = incidencias
    .filter((r) => r.colaborador === p.id)
    .sort((a, b) => b.inicio.localeCompare(a.inicio));
  const d = DIRECCIONES.find((x) => x.id === p.direccion);
  const inicioSemestre = `${hoy.slice(0, 4)}-${hoy.slice(5, 7) <= "06" ? "01" : "07"}-01`;
  const vacaciones = periodos
    .filter((v) => v.colaborador === p.id && v.fin >= inicioSemestre)
    .sort((a, b) => a.inicio.localeCompare(b.inicio));
  const grupos: { mes: string; filas: Incidencia[] }[] = [];
  for (const r of propias) {
    const m = r.inicio.slice(0, 7);
    const g = grupos.at(-1);
    if (g?.mes === m) g.filas.push(r);
    else grupos.push({ mes: m, filas: [r] });
  }

  return (
    <div className="inc flex flex-col gap-4">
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
              placeholder="Buscar colaborador por nombre o N.º…"
              aria-label="Buscar colaborador"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </label>
          <span className="dx-count num" aria-live="polite">
            {gente.length}{" "}
            {gente.length === 1 ? "colaborador" : "colaboradores"}
          </span>
        </div>
      </div>

      <div className="bento">
        <nav className="s4 ex-l" aria-label="Colaboradores">
          {gente.map((x, i) => {
            const mias = incidencias.filter((r) => r.colaborador === x.id);
            return (
              <button
                key={x.id}
                className={`ex-p${x.id === p.id ? " on" : ""}${n(x.id) ? "" : " zero"}`}
                type="button"
                aria-current={x.id === p.id}
                onClick={() => elegir(x.id)}
                style={{ animationDelay: `${Math.min(i, 12) * 0.03}s` }}
              >
                <span className="av">{iniciales(x)}</span>
                <span className="ex-pm">
                  <b>{nombreCompleto(x)}</b>
                  <small>
                    N.º {x.numero} ·{" "}
                    {DIRECCIONES.find((y) => y.id === x.direccion)?.corto}
                  </small>
                  <span className="ex-dots">
                    {TIPOS.filter((t) => mias.some((r) => r.tipo === t.id)).map(
                      (t) => (
                        <i
                          key={t.id}
                          style={{ background: t.color }}
                          title={t.plural}
                        />
                      ),
                    )}
                  </span>
                </span>
                <em className="num">{n(x.id)}</em>
              </button>
            );
          })}
          {!gente.length && (
            <p className="pz-vacio ex-nadie">Nadie coincide con la búsqueda.</p>
          )}
        </nav>

        <section
          className="s8 ex-r"
          aria-label={`Expediente de ${nombreCompleto(p)}`}
        >
          <div className="ex-h">
            <span className="ex-ring" aria-hidden="true" />
            <div className="ex-hl">
              <span className="av lg">{iniciales(p)}</span>
              <div>
                <span className="xp-ey" style={{ color: "#FFB4A6" }}>
                  Expediente de incidencias
                </span>
                <h2 className="disp">{nombreCompleto(p)}</h2>
                <p>
                  N.º {p.numero} · {p.denominacion} · {p.sede}
                </p>
                <p className="ex-dir">{d?.nombre}</p>
              </div>
            </div>
            <div className="ex-hr">
              <b className="num">{propias.length}</b>
              <span>
                {propias.length === 1
                  ? "incidencia registrada"
                  : "incidencias registradas"}
              </span>
              <span className="ex-pdf">
                <FileText size={14} strokeWidth={2.4} aria-hidden="true" />
                {propias.length
                  ? `${propias.length} de ${propias.length} con PDF adjunto`
                  : "Sin documentos"}
              </span>
              <button
                className="btn-w"
                type="button"
                onClick={() => setRegistro(true)}
              >
                <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
                Registrar para esta persona
              </button>
            </div>
          </div>

          <div className="ex-ty">
            {TIPOS.map((t) => {
              const k = propias.filter((r) => r.tipo === t.id).length;
              return (
                <span
                  key={t.id}
                  className={`ex-tc${k ? "" : " zero"}`}
                  style={{ "--c": t.color, "--t": t.tinte } as CSSProperties}
                >
                  <b className="num">{k}</b>
                  {t.plural}
                </span>
              );
            })}
          </div>

          {vacaciones.length > 0 && (
            <div className="ex-vac">
              <span className="lb">Vacaciones programadas</span>
              {vacaciones.map((v) => (
                <span
                  key={v.id}
                  className={`vchip${v.fin < hoy ? " past" : ""}`}
                >
                  <i />
                  {rango(v.inicio, v.fin)}
                  <small>{v.dias} días hábiles</small>
                </span>
              ))}
              <Link
                className="ex-vl"
                to={`/vacaciones/vacacionista?q=${encodeURIComponent(p.numero)}`}
              >
                Ver en Vacaciones →
              </Link>
            </div>
          )}

          {propias.length ? (
            <div className="tl">
              {grupos.map((g) => (
                <div key={g.mes} className="tl-g">
                  <span className="tl-m disp">{mes(g.mes)}</span>
                  {g.filas.map((r, i) => {
                    const T = TIPO[r.tipo];
                    const dias = diasNaturales(r.inicio, r.fin);
                    return (
                      <div
                        key={r.id}
                        className="tl-i"
                        style={
                          {
                            "--c": T.color,
                            "--t": T.tinte,
                            animationDelay: `${Math.min(i, 10) * 0.05}s`,
                          } as CSSProperties
                        }
                      >
                        <span className="tl-dot" aria-hidden="true" />
                        <div className="tl-c">
                          <div className="tl-top">
                            <span className="tp">
                              <i>{T.sigla}</i>
                              {T.nombre}
                            </span>
                            <span className="rw-f">{r.folio}</span>
                            {avisos.some((a) => a.incidencia === r.id) && (
                              <span className="rw-av">
                                Cruce con vacaciones
                              </span>
                            )}
                          </div>
                          <b className="tl-w">
                            {cuando(r)}
                            {T.rango && (
                              <small>
                                {" "}
                                · {dias} {dias === 1 ? "día" : "días"}
                              </small>
                            )}
                          </b>
                          <span className="tl-s">
                            {r.subtipo} — {r.observaciones}
                          </span>
                        </div>
                        <button
                          className="tl-pdf"
                          type="button"
                          onClick={() => setVisor(r.id)}
                          aria-label={`Ver PDF ${r.pdf.nombre}`}
                        >
                          <span className="mini" aria-hidden="true">
                            <i />
                            <i />
                            <i />
                            <em>PDF</em>
                          </span>
                          <span>
                            <b>Ver PDF</b>
                            <small>
                              {paginasPdf(r.pdf.paginas)} · {tamaño(r.pdf.kb)}
                            </small>
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          ) : (
            <div className="nm">
              <span className="nm-ic" aria-hidden="true">
                <FileText size={26} strokeWidth={2.2} />
              </span>
              <span className="disp" style={{ fontSize: 26, fontWeight: 700 }}>
                Expediente sin incidencias
              </span>
              <p>
                {p.nombre} {p.apellidoPaterno} no tiene incidencias registradas.
              </p>
              <button
                className="pill-btn lg"
                type="button"
                onClick={() => setRegistro(true)}
              >
                Registrar incidencia
              </button>
            </div>
          )}
        </section>
      </div>

      {registro && (
        <RegistroIncidencia
          datos={datos}
          colaborador={p.id}
          alCerrar={() => setRegistro(false)}
          alGuardar={alRegistrar}
        />
      )}
      {visor && (
        <Visor
          id={visor}
          lista={propias}
          contexto={`del expediente de ${p.nombre} ${p.apellidoPaterno}`}
          datos={datos}
          alCambiar={setVisor}
          alCerrar={() => setVisor(null)}
          alDescargar={(r) => descargarPdf(r, p)}
        />
      )}
    </div>
  );
}
