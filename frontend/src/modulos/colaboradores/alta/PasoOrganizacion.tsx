import { Building2, Users } from 'lucide-react';
import {
  ARBOL_PUESTOS,
  COORDINACION_PROPIA,
  DENOMINACIONES,
  DIRECCIONES,
  PUESTOS,
  SEDES,
  coordinacion,
  coordinacionesPorUnidad,
} from '../catalogos';
import { infoPlaza, subgerentesMaquinistas, vinculo } from '../reglas';
import type { PropsPaso } from './props';
import { Campo, Fichas, Selector, aria } from './campos';

export function PasoOrganizacion({ f, errores, cambiar, colaboradores }: PropsPaso) {
  const propio = f.coordinacion === COORDINACION_PROPIA;
  const externo = Boolean(f.coordinacion) && !propio;
  const co = coordinacion(f.coordinacion);
  const info = f.puesto ? infoPlaza(f.puesto, colaboradores) : null;
  const arbol = propio && f.direccion ? (ARBOL_PUESTOS[f.direccion] ?? []) : [];
  const subgerentes = info?.puesto.tipo === 'q' ? subgerentesMaquinistas(colaboradores) : null;
  const tipoVinculo = vinculo(f.coordinacion);

  return (
    <div className="md-sec">
      <div className="fg">
        <Campo id="rg-coord" etiqueta="Coordinación de pertenencia" obligatorio error={errores.coordinacion} ancho>
          <Selector {...aria('rg-coord', errores.coordinacion)} value={f.coordinacion} onChange={(e) => cambiar('coordinacion', e.target.value)}>
            <option value="">Selecciona la coordinación</option>
            {coordinacionesPorUnidad().map((g) => (
              <optgroup key={g.unidad} label={g.unidad}>
                {g.coordinaciones.map((c) => (
                  <option key={c.clave} value={c.clave}>
                    {c.clave} · {c.nombre.replace('Coordinación General', 'C. G.')}
                  </option>
                ))}
              </optgroup>
            ))}
          </Selector>
          {co && (
            <span className="co-full">
              <b>{co.nombre}</b>
              {co.unidad}
            </span>
          )}
        </Campo>
        <Campo etiqueta={<>Vínculo con CGOFP <small>(automático)</small></>} ancho>
          <div className={`ro${propio ? ' prop' : externo ? ' ext' : ''}`} aria-live="polite">
            {propio ? <Building2 size={18} strokeWidth={2} aria-hidden="true" /> : <Users size={18} strokeWidth={2} aria-hidden="true" />}
            {tipoVinculo || 'Se completa al elegir la coordinación'}
          </div>
        </Campo>
        <Campo etiqueta="Sede" obligatorio error={errores.sede} ancho>
          <Fichas etiqueta="Sede" opciones={SEDES} valor={f.sede} alElegir={(v) => cambiar('sede', v)} />
        </Campo>
        <Campo etiqueta="Denominación" obligatorio error={errores.denominacion} ancho>
          <Fichas etiqueta="Denominación" opciones={DENOMINACIONES} valor={f.denominacion} alElegir={(v) => cambiar('denominacion', v)} />
        </Campo>
        <Campo etiqueta="Dirección / Área de pertenencia" obligatorio error={errores.direccion} ancho>
          <div className="dirc" role="group" aria-label="Dirección o área">
            {DIRECCIONES.map((d) => (
              <button key={d.id} className={f.direccion === d.id ? 'on' : ''} type="button" aria-pressed={f.direccion === d.id} onClick={() => cambiar('direccion', d.id)}>
                <span className="dn disp">{d.numero}</span>
                <span>{d.nombre}</span>
              </button>
            ))}
          </div>
        </Campo>

        <Campo etiqueta="Puesto" obligatorio error={errores.puesto} ancho>
          {!f.coordinacion && (
            <div className="pu-wait">Elige primero la coordinación: el puesto se toma del organigrama de CGOFP o se escribe a mano si es personal externo.</div>
          )}
          {propio && !f.direccion && <div className="pu-wait">Elige la dirección o área para desplegar sus puestos.</div>}
          {arbol.length > 0 && (
            <div className="tree" role="listbox" aria-label="Puestos del organigrama">
              {arbol.map((clave, i) => {
                const p = PUESTOS[clave];
                if (!p) return null;
                const pi = infoPlaza(clave, colaboradores);
                const on = f.puesto === clave;
                const etiqueta =
                  p.tipo === 'u' ? (pi?.ocupadaPor ? 'Plaza única · ocupada' : 'Plaza única · disponible') : p.tipo === 't' ? '2 plazas · A1 y A2' : 'Múltiples plazas';
                const clase = p.tipo === 'u' ? (pi?.ocupadaPor ? 'busy' : 'free') : 'multi';
                return (
                  <button
                    key={clave}
                    className={`tn lv${p.nivel}${on ? ' on' : ''}`}
                    type="button"
                    role="option"
                    aria-selected={on}
                    style={{ animationDelay: `${(Math.min(i, 18) * 0.02).toFixed(3)}s` }}
                    onClick={() => cambiar('puesto', clave)}
                  >
                    <span className="tn-l">
                      {p.nivel < 3 && <small>{p.unidad}</small>}
                      {p.nombre}
                    </span>
                    <span className={`tg ${clase}`}>{etiqueta}</span>
                  </button>
                );
              })}
            </div>
          )}
          {externo && (
            <>
              <div className="tree off" aria-hidden="true">
                <span>Organigrama de CGOFP deshabilitado para personal externo</span>
              </div>
              <div className="mt-2.5">
                <Campo id="rg-libre" etiqueta="Puesto en su coordinación de origen" obligatorio error={errores.puestoOrigen}>
                  <input {...aria('rg-libre', errores.puestoOrigen)} className="in" autoComplete="off" placeholder="Escríbelo como aparece en su nombramiento" value={f.puestoOrigen} onChange={(e) => cambiar('puestoOrigen', e.target.value)} />
                </Campo>
              </div>
            </>
          )}
        </Campo>

        {info && propio && (
          <div className="pk w2">
            <span className="cr-k text-[#B9BBF7]">Puesto seleccionado</span>
            <b className="disp text-[19px] leading-[1.2] font-bold">{info.puesto.nombre}</b>
            <span className="text-[12.5px] leading-[1.4] text-white/70">{info.puesto.ruta.join('  ›  ')}</span>
            {info.unica && <span className={`pz-u ${info.ocupadaPor ? 'busy' : 'free'}`}>{info.ocupadaPor ? `Ocupada por ${info.ocupadaPor}` : 'Plaza única disponible'}</span>}
            {!info.unica && (
              <>
                <span className="lb text-white!">Identificador de plaza</span>
                <div className="chips" role="group" aria-label="Identificador de plaza">
                  {info.opciones.map((o) => {
                    const ocupada = info.ocupadas[o];
                    const on = f.plaza === o;
                    return (
                      <button
                        key={o}
                        className={`ch dk num${on ? ' on' : ''}${ocupada ? ' busy' : ''}`}
                        type="button"
                        title={ocupada ? `Ocupada por ${ocupada}` : 'Disponible'}
                        aria-label={ocupada ? `${o}, ocupada por ${ocupada}` : `${o}, disponible`}
                        aria-pressed={on}
                        aria-disabled={Boolean(ocupada)}
                        onClick={() => !ocupada && cambiar('plaza', o)}
                      >
                        {o}
                      </button>
                    );
                  })}
                </div>
                {errores.plaza && <span className="fe lt" role="alert">{errores.plaza}</span>}
              </>
            )}
            {subgerentes && (
              <>
                <span className="lb text-white!">
                  Reporta a<em aria-hidden="true">*</em>
                </span>
                <div className="reps" role="group" aria-label="Subgerente al que reporta">
                  {(['A1', 'A2'] as const).map((r) => (
                    <button key={r} className={f.reportaA === r ? 'on' : ''} type="button" aria-pressed={f.reportaA === r} onClick={() => cambiar('reportaA', r)}>
                      <b>Subgerente {r}</b>
                      <small>{subgerentes[r]}</small>
                    </button>
                  ))}
                </div>
                {errores.reportaA && <span className="fe lt" role="alert">{errores.reportaA}</span>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
