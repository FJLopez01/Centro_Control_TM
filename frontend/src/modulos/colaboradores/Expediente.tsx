import { useRef } from 'react';
import { X } from 'lucide-react';
import { Capa } from '../../componentes/Capa';
import { useDialogo } from '../../componentes/useDialogo';
import { COLOR_DENOMINACION, DOCUMENTOS, PUESTOS, direccion } from './catalogos';
import { etiquetaEstatus, iniciales, nombreCompleto, nombreCoordinacion, nombrePuesto, vinculo } from './reglas';
import type { Colaborador } from './tipos';

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

function fechaCorta(iso: string): string {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-').map(Number);
  return `${d} ${MESES[(m ?? 1) - 1]} ${a}`;
}

function telefono(t: string): string {
  return t.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3');
}

function Bloque({ titulo, filas }: { titulo: string; filas: [string, string][] }) {
  return (
    <section className="xp-sec">
      <h3>{titulo}</h3>
      <dl>
        {filas.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className="num">{v || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Expediente digital (consulta). Bajas y movimientos llegan con la sección Movimientos. */
export function Expediente({ colaborador: c, alCerrar }: { colaborador: Colaborador; alCerrar: () => void }) {
  const panel = useRef<HTMLElement>(null);
  useDialogo(panel, alCerrar);

  const puesto = c.puesto ? PUESTOS[c.puesto] : undefined;
  const [fondo, texto] = COLOR_DENOMINACION[c.denominacion];
  const militar = c.tipoPersonal === 'Militar';
  const docs = DOCUMENTOS.map((d) => ({ ...d, archivo: c.documentos[d.id] }));
  const completos = docs.filter((d) => d.archivo).length;
  const nombre = nombreCompleto(c);

  return (
    <Capa>
      <div className="ov" onClick={alCerrar} aria-hidden="true" />
      <aside className="xp" role="dialog" aria-modal="true" aria-label={`Expediente de ${nombre}`} ref={panel}>
        <div className="xp-h">
          <span className="xp-ey">Expediente digital</span>
          <button className="x-btn" type="button" aria-label="Cerrar expediente" onClick={alCerrar}>
            <X size={18} strokeWidth={2.4} aria-hidden="true" />
          </button>
        </div>
        <div className="xp-id">
          <span className="cr-ph big">{c.foto ? <img src={c.foto} alt="" /> : <span className="disp">{iniciales(c)}</span>}</span>
          <div className="flex min-w-0 flex-col gap-2">
            <span className="cr-den self-start" style={{ background: fondo, color: texto }}>
              {c.denominacion}
            </span>
            <span className="disp text-[30px] leading-none font-extrabold tracking-[-.03em]">{nombre}</span>
            <span className="num text-sm font-bold text-tinta-3">N.º {c.numero}</span>
            <span className={`st ${c.estatus} self-start`}>{etiquetaEstatus(c)}</span>
          </div>
        </div>
        <div className="xp-ruta">
          <span className="cr-k">Puesto</span>
          <b>{nombrePuesto(c)}</b>
          <span>{puesto ? puesto.ruta.join('  ›  ') : direccion(c.direccion).nombre}</span>
        </div>
        <Bloque
          titulo="Identificación"
          filas={[
            ['CURP', c.curp],
            ['RFC', c.rfc],
            ['Nacimiento', fechaCorta(c.fechaNacimiento)],
            ['Género', c.genero === 'F' ? 'Femenino' : 'Masculino'],
            ['Teléfono', telefono(c.telefono)],
            ['Correo', c.correo],
          ]}
        />
        <Bloque
          titulo="Laboral"
          filas={[
            ['Ingreso a Tren Maya', fechaCorta(c.fechaIngreso)],
            ['Tipo de personal', c.tipoPersonal],
            [militar ? 'Grado' : 'Grado académico', c.grado],
            ...(militar ? ([['Escalón', c.escalon], ['Matrícula militar', c.matricula]] as [string, string][]) : []),
            ['Contrato', c.contrato],
            ['Nivel salarial', c.nivel],
            ...(c.estatus === 'baja' ? ([['Fecha de baja', fechaCorta(c.fechaBaja)]] as [string, string][]) : []),
          ]}
        />
        <Bloque
          titulo="Organización"
          filas={[
            ['Coordinación', nombreCoordinacion(c.coordinacion)],
            ['Vínculo', vinculo(c.coordinacion)],
            ['Sede', c.sede],
            ['Plaza', c.plaza || (puesto?.tipo === 'u' ? 'Plaza única' : '—')],
            ...(c.reportaA ? ([['Reporta a', `Subgerente ${c.reportaA}`]] as [string, string][]) : []),
          ]}
        />
        <section className="xp-sec">
          <h3 className="flex items-center justify-between">
            Documentación
            <span className="num text-[13px] text-tinta-3">
              {completos} de {docs.length}
            </span>
          </h3>
          <div className="xp-bar" role="img" aria-label={`${completos} de ${docs.length} documentos adjuntos`}>
            <i style={{ width: `${Math.round((completos / docs.length) * 100)}%` }} />
          </div>
          {docs.map((d) => (
            <div key={d.id} className={`xp-doc ${d.archivo ? 'ok' : 'pend'}`}>
              <i aria-hidden="true" />
              <span>{d.nombre}</span>
              <em>{d.archivo || 'Pendiente'}</em>
            </div>
          ))}
        </section>
      </aside>
    </Capa>
  );
}
