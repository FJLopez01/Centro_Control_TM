import { useYo } from "../../api/auth";
import { IcoCandado, IcoTabla } from "./iconos";

/** Estado «sección en diseño» del lienzo, y «Acceso restringido · 403» para secciones de administrador. */
export default function SeccionEnDiseno({
  titulo,
  h1,
  descripcion,
  soloAdmin = false,
}: {
  titulo: string;
  h1: string;
  descripcion: string;
  soloAdmin?: boolean;
}) {
  const { data: yo } = useYo();
  const denegado = soloAdmin && !(yo?.permisos.administracion ?? []).includes("ver");
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, flex: 1 }}>
      <h1 style={{ margin: 0, fontSize: 26, lineHeight: "32px", fontWeight: 700, letterSpacing: ".02em" }}>{h1}</h1>
      <section className="card" style={{ flex: 1 }}>
        {denegado ? (
          <div className="empty">
            <span className="ei" style={{ background: "#F7E8ED", color: "#9C2348" }}>
              <IcoCandado tam={22} />
            </span>
            <strong>Acceso restringido · 403</strong>
            <span>Sección exclusiva del rol ADMINISTRADOR.</span>
          </div>
        ) : (
          <div className="empty">
            <span className="ei" style={{ background: "#F2F7F5", color: "#1E5B4F" }}>
              <IcoTabla tam={22} />
            </span>
            <strong>{titulo} · sección en diseño</strong>
            <span>{descripcion}</span>
          </div>
        )}
      </section>
    </div>
  );
}
