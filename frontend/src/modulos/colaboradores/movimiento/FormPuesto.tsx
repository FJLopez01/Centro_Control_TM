import { ARBOL_PUESTOS, COORDINACION_PROPIA, DIRECCIONES, PUESTOS, SEDES } from '../catalogos';
import { Campo, Fichas, Selector, aria } from '../alta/campos';
import { MOTIVOS_PUESTO, plazaParaMovimiento, type CapturaPuesto, type ErroresMovimiento } from '../reglasMovimientos';
import { subgerentesMaquinistas } from '../reglas';
import type { Colaborador } from '../tipos';

interface Props {
  readonly c: Colaborador;
  readonly f: CapturaPuesto;
  readonly errores: ErroresMovimiento;
  readonly colaboradores: readonly Colaborador[];
  readonly cambiar: <K extends keyof CapturaPuesto>(campo: K, valor: CapturaPuesto[K]) => void;
}

/** Dirección, puesto del organigrama con reglas de plaza única y multiplaza, sede, fecha y motivo. */
export function FormPuesto({ c, f, errores, colaboradores, cambiar }: Props) {
  const propio = c.coordinacion === COORDINACION_PROPIA;
  const arbol = propio && f.direccion ? (ARBOL_PUESTOS[f.direccion] ?? []) : [];
  const info = propio && f.puesto ? plazaParaMovimiento(f.puesto, c, colaboradores) : null;
  const subgerentes = info?.puesto.tipo === 'q' ? subgerentesMaquinistas(colaboradores) : null;

  return (
    <div className="fg">
      <Campo etiqueta="Dirección / Área" obligatorio error={errores.direccion} ancho>
        <div className="dirc" role="group" aria-label="Dirección o área">
          {DIRECCIONES.map((d) => (
            <button key={d.id} className={f.direccion === d.id ? 'on' : ''} type="button" aria-pressed={f.direccion === d.id} onClick={() => cambiar('direccion', d.id)}>
              <span className="dn disp">{d.numero}</span>
              <span>{d.nombre}</span>
            </button>
          ))}
        </div>
      </Campo>

      {propio ? (
        <Campo etiqueta="Puesto en el organigrama" obligatorio error={errores.puesto} ancho>
          {arbol.length > 0 && (
            <div className="tree" role="listbox" aria-label="Puestos del organigrama">
              {arbol.map((clave, i) => {
                const p = PUESTOS[clave];
                if (!p) return null;
                const pi = plazaParaMovimiento(clave, c, colaboradores);
                const on = f.puesto === clave;
                const actual = c.puesto === clave;
                const ocupada = p.tipo === 'u' && Boolean(pi?.ocupadaPor);
                const etiqueta = actual
                  ? 'Puesto actual'
                  : p.tipo === 'u'
                    ? ocupada
                      ? 'Plaza única · ocupada'
                      : 'Plaza única · disponible'
                    : p.tipo === 't'
                      ? '2 plazas · A1 y A2'
                      : 'Múltiples plazas';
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
                    <span className={`tg ${actual ? 'multi' : p.tipo === 'u' ? (ocupada ? 'busy' : 'free') : 'multi'}`}>{etiqueta}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Campo>
      ) : (
        <Campo id="mv-libre" etiqueta="Puesto en su coordinación de origen" obligatorio error={errores.puestoOrigen} ancho pista="Personal externo: el organigrama de CGOFP no aplica.">
          <input {...aria('mv-libre', errores.puestoOrigen)} className="in" maxLength={120} value={f.puestoOrigen} onChange={(e) => cambiar('puestoOrigen', e.target.value)} />
        </Campo>
      )}

      {info && (
        <div className="pk w2">
          <span className="cr-k text-[#B9BBF7]">{f.puesto === c.puesto ? 'Puesto actual' : 'Nuevo puesto'}</span>
          <b className="disp text-[19px] leading-[1.2] font-bold">{info.puesto.nombre}</b>
          <span className="text-[12.5px] leading-[1.4] text-white/70">{info.puesto.ruta.join('  ›  ')}</span>
          {info.unica && (
            <span className={`pz-u ${info.ocupadaPor ? 'busy' : 'free'}`}>
              {f.puesto === c.puesto ? 'Plaza única · la ocupa actualmente' : info.ocupadaPor ? `Plaza única · ocupada por ${info.ocupadaPor}` : 'Plaza única · disponible'}
            </span>
          )}
          {!info.unica && (
            <>
              <span className="lb text-white!">Identificador de plaza</span>
              <div className="chips" role="group" aria-label="Identificador de plaza">
                {info.opciones.map((o) => {
                  const ocupada = info.ocupadas[o];
                  const suya = c.puesto === f.puesto && c.plaza === o;
                  const on = f.plaza === o;
                  return (
                    <button
                      key={o}
                      className={`ch dk num${on ? ' on' : ''}${ocupada ? ' busy' : ''}`}
                      type="button"
                      title={suya ? 'Su plaza actual' : ocupada ? `Ocupada por ${ocupada}` : 'Disponible'}
                      aria-label={suya ? `${o}, su plaza actual` : ocupada ? `${o}, ocupada por ${ocupada}` : `${o}, disponible`}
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

      <Campo etiqueta="Sede" obligatorio error={errores.sede} ancho>
        <Fichas etiqueta="Sede" opciones={SEDES} valor={f.sede} alElegir={(s) => cambiar('sede', s)} />
      </Campo>
      <Campo id="mv-fe" etiqueta="Fecha efectiva" obligatorio error={errores.fecha}>
        <input {...aria('mv-fe', errores.fecha)} className="in" type="date" value={f.fecha} onChange={(e) => cambiar('fecha', e.target.value)} />
      </Campo>
      <Campo id="mv-mot" etiqueta="Motivo" obligatorio error={errores.motivo}>
        <Selector {...aria('mv-mot', errores.motivo)} value={f.motivo} onChange={(e) => cambiar('motivo', e.target.value)}>
          <option value="">Selecciona el motivo</option>
          {MOTIVOS_PUESTO.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </Selector>
      </Campo>
    </div>
  );
}
