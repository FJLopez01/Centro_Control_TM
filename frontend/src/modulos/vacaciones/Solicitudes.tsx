import { useState } from "react";
import { useSearchParams } from "react-router";
import { Plus, Search, X } from "lucide-react";
import { Aviso } from "../../componentes/Aviso";
import { useTituloDocumento } from "../../componentes/TituloDocumento";
import { useServicios } from "../../servicios/ServiciosContexto";
import { useUsuario } from "../../sesion/SesionContexto";
import {
  useMenosMovimiento,
  useTemporizadores,
} from "../../utilidades/movimiento";
import { DIRECCIONES } from "../colaboradores/catalogos";
import { MenuFiltro } from "../colaboradores/MenuFiltro";
import { hoyIso, iniciales, nombreCompleto } from "../colaboradores/reglas";
import { colorDe } from "./calendario/VistasCalendario";
import { dia, fechaMedia, rango } from "./reglas";
import {
  ETAPAS,
  ETIQUETA_ESTADO,
  ROLES,
  coincideSolicitud,
  enCurso,
  etiquetaRol,
  puedeAprobar,
  puedeFirmar,
  revisar,
  solicitudesDelRol,
  titular,
  type Rol,
} from "./reglasSolicitudes";
import type { EstadoSolicitud, NuevaSolicitud, SolicitudCambio } from "./tipos";
import { usePrograma, type DatosVacaciones } from "./usePrograma";
import { ConfirmarAccion } from "./solicitudes/ConfirmarAccion";
import { PanelRevision, type Accion } from "./solicitudes/PanelRevision";
import { RegistroSolicitud } from "./solicitudes/RegistroSolicitud";
import "../colaboradores/colaboradores.css";
import "./vacaciones.css";

export function Solicitudes() {
  useTituloDocumento("Solicitudes · Vacaciones");
  const { estado, reintentar, refrescar } = usePrograma();

  if (estado.fase === "cargando")
    return (
      <section
        className="vac sl-list"
        aria-busy="true"
        aria-label="Cargando solicitudes"
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="sk sl-sk"
            style={{ animationDelay: `${i * 0.1}s` }}
          />
        ))}
      </section>
    );

  if (estado.fase === "error")
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">No se pudieron cargar las solicitudes.</h2>
        <p className="e-p">Revisa tu conexión y vuelve a intentarlo.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );

  return <SolicitudesListas datos={estado} refrescar={refrescar} />;
}

const ETAPA_IDS = ETAPAS.map(([k]) => k);

function SolicitudesListas({
  datos,
  refrescar,
}: {
  datos: DatosVacaciones;
  refrescar: () => Promise<void>;
}) {
  const hoy = hoyIso(new Date());
  const usuario = useUsuario();
  const { vacaciones } = useServicios();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const [params, setParams] = useSearchParams();
  const [registrando, setRegistrando] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nueva, setNueva] = useState("");

  const todas = datos.programa.solicitudes;
  const folio = params.get("folio") ?? "";
  const abierta = todas.find((s) => s.folio === folio);
  const rol: Rol = ROLES.includes(params.get("rol") ?? "")
    ? (params.get("rol") as Rol)
    : "coord";
  const etapaParam = params.get("etapa") ?? "";
  const etapa: EstadoSolicitud = ETAPA_IDS.includes(
    etapaParam as EstadoSolicitud,
  )
    ? (etapaParam as EstadoSolicitud)
    : (abierta?.estado ?? (rol === "coord" ? "apr" : "pend"));
  const busqueda = params.get("q") ?? "";
  const todasDirecciones = rol === "adm" || rol === "coord";
  const direccion =
    todasDirecciones && DIRECCIONES.some((d) => d.id === params.get("dir"))
      ? (params.get("dir") ?? "")
      : "";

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

  const contexto = {
    ...datos,
    solicitudes: todas,
    licencias: datos.programa.licencias,
  };
  const persona = (s: SolicitudCambio) => datos.personas.get(s.colaborador);
  const base = solicitudesDelRol(rol, todas, datos.personas);
  const coincide = (s: SolicitudCambio) =>
    coincideSolicitud(s, persona(s), busqueda, direccion);
  const mia = (s: SolicitudCambio) => {
    const p = persona(s);
    return !!p && (puedeAprobar(rol, s, p) || puedeFirmar(rol, s));
  };
  const lista = base
    .filter((s) => s.estado === etapa && coincide(s))
    .sort((a, b) => b.fechaSolicitud.localeCompare(a.fechaSolicitud));

  const coordinacion = titular("cg", datos.plantilla);
  const yo =
    rol === "adm"
      ? { nombre: usuario.nombre, cargo: usuario.area }
      : rol === "coord"
        ? coordinacion
        : titular(rol, datos.plantilla);
  const descripcion =
    rol === "adm"
      ? "Registras las solicitudes que el colaborador entrega por escrito, por correo institucional o en ventanilla. Después las aprueba su Director y las firma la Coordinación."
      : rol === "coord"
        ? "Firmas los cambios que ya aprobó el Director de cada Dirección y apruebas los de la Coordinación General."
        : "Apruebas o rechazas los cambios de tu Dirección. Al aprobar, pasan a firma de la Coordinación de la CGOFP.";
  const pendientes = base.filter((s) => s.estado === "pend");
  const porFirmar = base.filter((s) => s.estado === "apr");
  const criticas = [...pendientes, ...porFirmar].filter(
    (s) => revisar(s, contexto, hoy).critica,
  ).length;
  const masAntigua = pendientes.map((s) => s.fechaSolicitud).sort()[0];

  const avisar = (texto: string, id: string) => {
    setAviso(texto);
    setNueva(id);
    despues(2600, () => setNueva(""));
    despues(4200, () => setAviso(null));
  };

  async function registrar(n: NuevaSolicitud) {
    const s = await vacaciones.registrarSolicitud(n);
    await refrescar();
    setRegistrando(false);
    const p = datos.personas.get(s.colaborador);
    const d = titular(p?.direccion ?? "", datos.plantilla);
    cambiar({ etapa: "pend", q: "", dir: "" });
    avisar(`${s.folio} registrada · turnada a ${d.nombre}, ${d.cargo}`, s.id);
  }

  async function resolver(s: SolicitudCambio, a: Accion, motivo: string) {
    const p = persona(s);
    const quien =
      a === "fir" || p?.direccion === "cg"
        ? coordinacion
        : titular(p?.direccion ?? "", datos.plantilla);
    const r = await vacaciones.resolverSolicitud(
      s.id,
      a === "rec"
        ? { accion: a, quien: quien.nombre, cargo: quien.cargo, motivo }
        : { accion: a, quien: quien.nombre, cargo: quien.cargo },
    );
    await refrescar();
    setAccion(null);
    cambiar({ etapa: r.estado });
    avisar(
      a === "apr"
        ? `${r.folio} aprobada · pendiente de firma`
        : a === "rec"
          ? `${r.folio} rechazada`
          : `${r.folio} firmada · calendario actualizado`,
      r.id,
    );
  }

  const abiertaPersona = abierta && persona(abierta);
  const revisionAbierta = abierta && revisar(abierta, contexto, hoy);
  const directorAbierta =
    abiertaPersona &&
    (abiertaPersona.direccion === "cg"
      ? coordinacion
      : titular(abiertaPersona.direccion, datos.plantilla));
  const ranuraAbierta = abierta
    ? (datos.periodos.find((e) => e.id === abierta.periodo)?.ranura ??
      "Periodo")
    : "";
  const conteo = `${lista.length} ${lista.length === 1 ? "solicitud" : "solicitudes"}`;

  return (
    <div className="vac flex flex-col gap-4">
      <section className="sl-role up d4" aria-label="Rol de quien revisa">
        <div className="sl-role-w">
          <span className="og-p-ey">Viendo como</span>
          <b>{yo.nombre}</b>
          <small>{yo.cargo}</small>
        </div>
        <div className="c-seg" role="group" aria-label="Cambiar rol">
          {ROLES.map((k) => (
            <button
              key={k}
              className={rol === k ? "on" : ""}
              type="button"
              aria-pressed={rol === k}
              onClick={() =>
                cambiar({
                  rol: k === "coord" ? "" : k,
                  etapa: "",
                  dir: "",
                  folio: "",
                })
              }
            >
              {etiquetaRol(k)}
            </button>
          ))}
        </div>
        <p>{descripcion}</p>
      </section>

      <section className="sl-hero up d5" aria-label="Etapas de seguimiento">
        <div className="sl-pipe" role="tablist" aria-label="Etapas">
          {ETAPAS.map(([k, l, sub], i) => {
            const on = etapa === k;
            return (
              <button
                key={k}
                className={`sl-st ${k}${on ? " on" : ""}`}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => cambiar({ etapa: k, folio: "" })}
              >
                <span className="sl-sn num">{i + 1}</span>
                <b className="disp num">
                  {base.filter((s) => s.estado === k && coincide(s)).length}
                </b>
                <span>
                  {l}
                  <small>{sub}</small>
                </span>
                <i aria-hidden="true" />
              </button>
            );
          })}
        </div>
        <div className="sl-flow">
          <span className="og-p-ey">
            Solicitudes de cambio · registro interno
          </span>
          <div>
            <b className="disp num">{base.filter(mia).length}</b>
            <span>esperan una acción tuya en este rol</span>
          </div>
          <div>
            <b className="disp num">{pendientes.length}</b>
            <span>
              con el Director · {porFirmar.length} pendientes de firma
            </span>
          </div>
          <div>
            <b className="disp num">{criticas}</b>
            <span>con alertas críticas por revisar</span>
          </div>
          <small>
            {masAntigua
              ? `La más antigua sin atender es del ${fechaMedia(masAntigua)}`
              : "Nada pendiente con los Directores"}
          </small>
          {rol === "adm" ? (
            <button
              className="pill-btn go lg nr-go"
              type="button"
              onClick={() => setRegistrando(true)}
            >
              <Plus size={16} strokeWidth={2.6} aria-hidden="true" />
              Registrar solicitud
            </button>
          ) : (
            <button
              className="sl-portal"
              type="button"
              onClick={() =>
                cambiar({ rol: "adm", etapa: "", dir: "", folio: "" })
              }
            >
              Las registra el personal administrativo · ver como Registro →
            </button>
          )}
        </div>
      </section>

      <section className="c-fbar up d5" aria-label="Buscar solicitudes">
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
              placeholder="Folio, nombre o N.º de empleado…"
              aria-label="Buscar solicitud"
              value={busqueda}
              onChange={(e) => cambiar({ q: e.target.value })}
            />
            {busqueda && (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => cambiar({ q: "" })}
              >
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          {todasDirecciones && (
            <MenuFiltro
              etiqueta="Dirección"
              todas="Todas"
              valor={direccion}
              total={base.filter((s) => s.estado === etapa).length}
              opciones={DIRECCIONES.map((d) => ({
                valor: d.id,
                etiqueta: `${d.numero} · ${d.corto}`,
                cantidad: base.filter(
                  (s) => s.estado === etapa && persona(s)?.direccion === d.id,
                ).length,
              }))}
              alElegir={(v) => cambiar({ dir: v })}
            />
          )}
          <div className="c-crit" style={{ marginLeft: "auto" }}>
            <span className="dx-count" aria-live="polite">
              {conteo}
            </span>
          </div>
        </div>
      </section>

      {!lista.length ? (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="e-k">Solicitudes</span>
          <h2 className="disp e-t">
            {!base.length
              ? "Aún no llegan solicitudes de cambio"
              : busqueda || direccion
                ? "Ninguna solicitud coincide"
                : {
                    pend: "Sin cambios pendientes de aprobar",
                    apr: "Nada pendiente de firma",
                    rec: "Sin solicitudes rechazadas",
                    fir: "Aún no hay cambios firmados",
                  }[etapa]}
          </h2>
          <p className="e-p">
            {!base.length
              ? "Las solicitudes que el colaborador entregue por escrito, por correo o en ventanilla se registran aquí y siguen la ruta Director → Coordinación."
              : busqueda || direccion
                ? "Quita la búsqueda o el filtro de Dirección."
                : "Todo al día en esta etapa."}
          </p>
          {(busqueda || direccion) && (
            <button
              className="btn-w"
              type="button"
              onClick={() => cambiar({ q: "", dir: "" })}
            >
              Limpiar filtros
            </button>
          )}
        </section>
      ) : (
        <section className="sl-list" aria-label={conteo}>
          {lista.map((s, i) => {
            const p = persona(s);
            if (!p) return null;
            const d = DIRECCIONES.find((x) => x.id === p.direccion);
            const { col } = colorDe(p);
            const r = revisar(s, contexto, hoy);
            const n = r.alertas.length;
            const natural = dia(s.fin) - dia(s.inicio) + 1;
            const director =
              p.direccion === "cg"
                ? coordinacion
                : titular(p.direccion, datos.plantilla);
            const responde =
              s.estado === "pend"
                ? `Espera a ${director.nombre}`
                : s.estado === "apr"
                  ? `Aprobó ${s.resolvio} · falta firma`
                  : s.estado === "rec"
                    ? `Rechazó ${s.resolvio}`
                    : `Firmó ${s.firmo}`;
            const ranura =
              datos.periodos.find((e) => e.id === s.periodo)?.ranura ??
              "Periodo";
            const clases = [
              abierta?.id === s.id && "sel",
              nueva === s.id && "new",
              mia(s) && "mine",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <button
                key={s.id}
                className={`sl-r ${clases}`}
                type="button"
                style={{
                  animationDelay: `${reducido ? 0 : (Math.min(i, 14) * 0.035).toFixed(3)}s`,
                  ["--c" as string]: col,
                }}
                aria-label={`${s.folio} · ${nombreCompleto(p)} · ${rango(s.inicio, s.fin)} · ${ETIQUETA_ESTADO[s.estado]}`}
                onClick={() => cambiar({ folio: s.folio })}
              >
                <span className="sl-f">
                  <b className="num">{s.folio}</b>
                  <small>Cambio · {ranura}</small>
                </span>
                <span className="sl-p">
                  <span className="og-av" style={{ background: col }}>
                    {iniciales(p)}
                  </span>
                  <span>
                    <b>{nombreCompleto(p)}</b>
                    <small>
                      <span className="num">N.º {p.numero}</span> · {d?.corto}
                    </small>
                  </span>
                </span>
                <span className="sl-per">
                  <b>{rango(s.inicio, s.fin)}</b>
                  <small>
                    <span className="num">{r.dias}</span> días efectivos ·{" "}
                    {natural} en calendario
                  </small>
                </span>
                <span className="sl-meta">
                  <small>
                    Solicitada el{" "}
                    <b className="num">{fechaMedia(s.fechaSolicitud)}</b>
                  </small>
                  <span className="cn app">{s.canal}</span>
                </span>
                <span className="sl-end">
                  {n > 0 && enCurso(s) && (
                    <span className={`al ${r.critica ? "crit" : "warn"}`}>
                      {n} {n === 1 ? "alerta" : "alertas"}
                    </span>
                  )}
                  <span className={`ve ${s.estado}`}>
                    {ETIQUETA_ESTADO[s.estado]}
                  </span>
                  <small>{responde}</small>
                </span>
              </button>
            );
          })}
        </section>
      )}

      {abierta && abiertaPersona && revisionAbierta && directorAbierta && (
        <PanelRevision
          solicitud={abierta}
          persona={abiertaPersona}
          revision={revisionAbierta}
          datos={datos}
          rol={rol}
          director={directorAbierta}
          coordinacion={coordinacion}
          bloqueado={!!accion}
          alCerrar={() => cambiar({ folio: "" })}
          alActuar={setAccion}
        />
      )}
      {abierta &&
        abiertaPersona &&
        revisionAbierta &&
        directorAbierta &&
        accion && (
          <ConfirmarAccion
            accion={accion}
            solicitud={abierta}
            nombre={`${abiertaPersona.nombre.split(" ")[0]} ${abiertaPersona.apellidoPaterno}`}
            ranura={ranuraAbierta}
            revision={revisionAbierta}
            director={directorAbierta}
            coordinacion={coordinacion}
            alCancelar={() => setAccion(null)}
            alConfirmar={(motivo) => resolver(abierta, accion, motivo)}
          />
        )}
      {registrando && (
        <RegistroSolicitud
          datos={datos}
          hoy={hoy}
          registro={usuario.nombre}
          alCerrar={() => setRegistrando(false)}
          alRegistrar={registrar}
        />
      )}
      {aviso && <Aviso texto={aviso} />}
    </div>
  );
}
