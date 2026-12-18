import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Mail } from "lucide-react";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { iniciales, nombreCompleto } from "../colaboradores/reglas";
import {
  dia,
  DIAS_SEMANA,
  diaSemana,
  fechaLarga,
  rango,
} from "../vacaciones/reglas";
import { ConIncidencias } from "./ConIncidencias";
import { franja, listaDias, mensajeAviso } from "./reglas";
import type { AvisoCruce, EstadoAviso } from "./tipos";
import type { DatosModulo } from "./useIncidencias";
import { descargarPdf, Visor } from "./Visor";

export function Avisos() {
  useTituloDocumento("Avisos de cruce · Incidencias");
  return (
    <ConIncidencias que="los avisos">
      {(datos) => <Lista datos={datos} />}
    </ConIncidencias>
  );
}

type Pestaña = "" | EstadoAviso;
const PESTAÑAS: readonly [Pestaña, string, string][] = [
  ["", "Todos", "all"],
  ["env", "Pendientes de reprogramar", "env"],
  ["rep", "Reprogramación solicitada", "rep"],
];

function Lista({ datos }: { datos: DatosModulo }) {
  const [params, setParams] = useSearchParams();
  const [visor, setVisor] = useState<string | null>(null);
  const { avisos, incidencias, personas } = datos;
  const estado: Pestaña =
    params.get("estado") === "env" || params.get("estado") === "rep"
      ? (params.get("estado") as EstadoAviso)
      : "";
  const abierto = params.get("aviso");
  const pendientes = avisos.filter((a) => a.estado === "env");
  const diasPorReprogramar = pendientes.reduce((t, a) => t + a.dias.length, 0);
  const lista = avisos
    .filter((a) => !estado || a.estado === estado)
    .sort(
      (a, b) =>
        (a.estado === "env" ? 0 : 1) - (b.estado === "env" ? 0 : 1) ||
        b.fecha.localeCompare(a.fecha),
    );

  const cambiar = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };
  const licencia = visor ? incidencias.find((r) => r.id === visor) : undefined;
  const titular = licencia && personas.get(licencia.colaborador);

  return (
    <div className="inc flex flex-col gap-4">
      <div className="ah">
        <div className="ah-l">
          <span className="xp-ey" style={{ color: "#FFB4A6" }}>
            Regla · Licencia médica × Vacaciones
          </span>
          <span className="disp ah-n">
            <b className="num">{pendientes.length}</b>{" "}
            {pendientes.length === 1
              ? "aviso pendiente de reprogramar"
              : "avisos pendientes de reprogramar"}
          </span>
          <p>
            Cuando una licencia médica cae sobre vacaciones programadas, el
            sistema avisa al colaborador, le indica qué días se cruzan y vincula
            el PDF de la licencia como soporte. Esos días no se descuentan y el
            periodo pasa a «Reprogramación por licencia médica».
          </p>
        </div>
        <div className="ah-r">
          <b className="num">{diasPorReprogramar}</b>
          <span>
            {diasPorReprogramar === 1
              ? "día hábil por reprogramar"
              : "días hábiles por reprogramar"}
          </span>
          <Link
            className="btn-w"
            to="/vacaciones/calendario"
            style={{ textDecoration: "none" }}
          >
            Ir a Vacaciones →
          </Link>
        </div>
      </div>

      <div className="c-fbar">
        <div className="c-frow">
          <div className="dx-st" role="group" aria-label="Estado del aviso">
            {PESTAÑAS.map(([k, l, c]) => (
              <button
                key={c}
                className={`${c}${estado === k ? " on" : ""}`}
                type="button"
                aria-pressed={estado === k}
                onClick={() => cambiar("estado", k)}
              >
                <i />
                {l}
                <em>
                  {k
                    ? avisos.filter((a) => a.estado === k).length
                    : avisos.length}
                </em>
              </button>
            ))}
          </div>
        </div>
      </div>

      {lista.length ? (
        <div className="avl">
          {lista.map((a, i) => (
            <Tarjeta
              key={a.id}
              a={a}
              datos={datos}
              retraso={Math.min(i, 8) * 0.06}
              abierto={abierto === a.id}
              alAlternar={() => cambiar("aviso", abierto === a.id ? "" : a.id)}
              alVerPdf={() => setVisor(a.incidencia)}
            />
          ))}
        </div>
      ) : avisos.length ? (
        <div className="nm">
          <span className="disp" style={{ fontSize: 26, fontWeight: 700 }}>
            Nada en esta pestaña
          </span>
          <p>No hay avisos con este estado.</p>
        </div>
      ) : (
        <div className="empty">
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="e-k">Sin cruces</span>
          <span className="disp e-t">
            Ninguna licencia médica coincide con vacaciones
          </span>
          <p className="e-p">
            Cuando una licencia médica caiga sobre un periodo programado, el
            aviso aparecerá aquí con los días que se cruzan.
          </p>
        </div>
      )}

      {licencia && titular && (
        <Visor
          id={licencia.id}
          lista={[licencia]}
          contexto={`del aviso de ${titular.nombre} ${titular.apellidoPaterno}`}
          datos={datos}
          alCambiar={setVisor}
          alCerrar={() => setVisor(null)}
          alDescargar={(r) => descargarPdf(r, titular)}
        />
      )}
    </div>
  );
}

interface PropsTarjeta {
  readonly a: AvisoCruce;
  readonly datos: DatosModulo;
  readonly retraso: number;
  readonly abierto: boolean;
  readonly alAlternar: () => void;
  readonly alVerPdf: () => void;
}

function Tarjeta({
  a,
  datos,
  retraso,
  abierto,
  alAlternar,
  alVerPdf,
}: PropsTarjeta) {
  const p = datos.personas.get(a.colaborador);
  const r = datos.incidencias.find((x) => x.id === a.incidencia);
  const v = datos.periodos.find((x) => x.id === a.periodo);
  if (!p || !r || !v) return null;
  const n = a.dias.length;
  const dias = franja(r.inicio, r.fin, v.inicio, v.fin, datos.inhabiles);
  return (
    <article
      className={`av-c${abierto ? " open" : ""}`}
      style={{ animationDelay: `${retraso}s` }}
      aria-label={`Aviso de cruce de ${nombreCompleto(p)}`}
    >
      <div className="av-h">
        <span className="av">{iniciales(p)}</span>
        <div className="av-who">
          <b>{nombreCompleto(p)}</b>
          <small>
            N.º {p.numero} ·{" "}
            {DIRECCIONES.find((d) => d.id === p.direccion)?.corto} · {p.sede}
          </small>
        </div>
        <span className={`st ${a.estado}`}>
          {a.estado === "env"
            ? "Pendiente de reprogramar"
            : "Reprogramación solicitada"}
        </span>
      </div>
      <div className="av-x">
        <div className="av-b lic">
          <span className="lb">Licencia médica</span>
          <b>{rango(r.inicio, r.fin)}</b>
          <small>
            {r.folio} · {r.subtipo}
          </small>
        </div>
        <div className="av-k">
          <b className="num">{n}</b>
          <small>
            {n === 1 ? "día hábil se cruza" : "días hábiles se cruzan"}
          </small>
        </div>
        <div className="av-b vac">
          <span className="lb">Vacaciones programadas</span>
          <b>{rango(v.inicio, v.fin)}</b>
          <small>{v.dias} días hábiles</small>
        </div>
      </div>
      <div
        className="strip"
        role="img"
        aria-label={`Días que se cruzan: ${listaDias(a.dias)}`}
      >
        {dias.map((d) => (
          <span
            key={d.fecha}
            className={`sd ${d.clase}`}
            title={fechaLarga(d.fecha)}
          >
            <small>{DIAS_SEMANA[diaSemana(dia(d.fecha))]!.charAt(0)}</small>
            {Number(d.fecha.slice(8))}
          </span>
        ))}
      </div>
      <div className="av-lg">
        <span>
          <i className="lic" />
          Licencia
        </span>
        <span>
          <i className="vac" />
          Vacaciones
        </span>
        <span>
          <i className="x" />
          Cruce (no se descuenta)
        </span>
        <span className="av-at">Aviso del {fechaLarga(a.fecha)}</span>
      </div>
      {abierto && (
        <div className="msg">
          <span className="msg-h">
            <Mail size={14} strokeWidth={2.4} aria-hidden="true" />
            Mensaje para {p.nombre} {p.apellidoPaterno}
          </span>
          <p>
            {mensajeAviso(
              p.nombre,
              r.folio,
              [r.inicio, r.fin],
              [v.inicio, v.fin],
              a.dias,
            )}
          </p>
          <span className="msg-att">
            <span className="pdf-ic sm">
              <i />
              PDF
            </span>
            {r.pdf.nombre}
          </span>
        </div>
      )}
      <div className="av-f">
        <button className="pill-btn" type="button" onClick={alVerPdf}>
          Ver PDF de la licencia
        </button>
        <button
          className="pill-btn ghost"
          type="button"
          aria-expanded={abierto}
          onClick={alAlternar}
        >
          {abierto ? "Ocultar mensaje" : "Ver mensaje del aviso"}
        </button>
      </div>
    </article>
  );
}
