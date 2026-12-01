import { CloudDownload } from "lucide-react";
import type { EstadoSistema } from "../api/sistema";

export default function VersionDesactualizada({ estado }: { estado: EstadoSistema }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gris-100 p-6 font-sans text-gris-900">
      <div role="alert" className="flex max-w-md flex-col gap-4 rounded-xl border border-gris-150 bg-white p-8 shadow-md">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-info-fondo text-info">
          <CloudDownload size={24} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h1 className="m-0 text-xl leading-7 font-semibold">Actualiza la aplicación</h1>
        <p className="m-0 text-sm leading-[22px] text-gris-700">
          Esta versión ({estado.version}) ya no es compatible con la base de datos. Instala la versión {estado.version_minima} o
          posterior desde la carpeta compartida, o avisa al administrador del sistema.
        </p>
      </div>
    </div>
  );
}
