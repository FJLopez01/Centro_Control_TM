import { fechaCorta } from '../../../utilidades/formato';
import { COORDINACION_PROPIA, coordinacion, coordinacionesPorUnidad } from '../catalogos';
import { ETIQUETA_VIGENCIA, comisionEnCurso, modosDisponibles, vigencia, type CapturaComision } from '../comisiones';
import { Campo, Segmento, Selector, aria } from '../alta/campos';
import type { Colaborador } from '../tipos';
import type { ErroresMovimiento } from '../reglasMovimientos';

const INTRO: Readonly<Record<CapturaComision['modo'], string>> = {
  enviar: 'Personal propio de CGOFP que saldrá a apoyar a otra coordinación. Conserva su plaza durante la comisión.',
  vigencia: 'Comisionado recibido sin vigencia registrada. Captura las fechas y el oficio de la comisión.',
  prorrogar: 'Amplía la fecha de término con el oficio que la respalda.',
  concluir: 'Registra la fecha en que termina la comisión.',
};

interface Props {
  readonly c: Colaborador;
  readonly f: CapturaComision;
  readonly errores: ErroresMovimiento;
  readonly hoy: string;
  readonly cambiar: <K extends keyof CapturaComision>(campo: K, valor: CapturaComision[K]) => void;
}

export function FormComision({ c, f, errores, hoy, cambiar }: Props) {
  const actual = comisionEnCurso(c);
  const v = vigencia(actual, hoy);
  const destinos = coordinacionesPorUnidad()
    .map((g) => ({ ...g, coordinaciones: g.coordinaciones.filter((x) => x.clave !== COORDINACION_PROPIA) }))
    .filter((g) => g.coordinaciones.length);

  return (
    <>
      <p className="og-p-txt">{INTRO[f.modo]}</p>
      {actual && (
        <div className="mv-cur">
          <span className="og-p-ey text-[#B9BBF7]!">Comisión actual</span>
          <b>
            {actual.sentido === 'enviada'
              ? `Enviado a ${coordinacion(actual.coordinacion)?.nombre ?? actual.coordinacion}`
              : `Comisionado de ${coordinacion(c.coordinacion)?.nombre ?? c.coordinacion}`}
          </b>
          <span className="num">
            {fechaCorta(actual.inicio)} → {fechaCorta(actual.fin)} · {actual.oficio || 'sin oficio'}
          </span>
          <span className={`vg ${v.estado} self-start`}>{ETIQUETA_VIGENCIA[v.estado]}</span>
        </div>
      )}
      {modosDisponibles(c).length > 1 && (
        <Segmento
          etiqueta="Acción sobre la comisión"
          opciones={[
            { valor: 'prorrogar', etiqueta: 'Prorrogar vigencia' },
            { valor: 'concluir', etiqueta: 'Concluir comisión' },
          ]}
          valor={f.modo}
          alElegir={(m) => cambiar('modo', m)}
        />
      )}
      <div className="fg">
        {f.modo === 'enviar' && (
          <Campo id="mv-dest" etiqueta="Coordinación destino" obligatorio error={errores.destino} ancho>
            <Selector {...aria('mv-dest', errores.destino)} value={f.destino} onChange={(e) => cambiar('destino', e.target.value)}>
              <option value="">Selecciona la coordinación destino</option>
              {destinos.map((g) => (
                <optgroup key={g.unidad} label={g.unidad}>
                  {g.coordinaciones.map((x) => (
                    <option key={x.clave} value={x.clave}>
                      {x.clave} · {x.nombre.replace('Coordinación General', 'C. G.')}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Selector>
          </Campo>
        )}
        {(f.modo === 'enviar' || f.modo === 'vigencia') && (
          <>
            <Campo id="mv-ini" etiqueta="Inicio" obligatorio error={errores.inicio}>
              <input {...aria('mv-ini', errores.inicio)} className="in" type="date" value={f.inicio} onChange={(e) => cambiar('inicio', e.target.value)} />
            </Campo>
            <Campo id="mv-fin" etiqueta="Término" obligatorio error={errores.fin}>
              <input {...aria('mv-fin', errores.fin)} className="in" type="date" value={f.fin} onChange={(e) => cambiar('fin', e.target.value)} />
            </Campo>
            <Campo id="mv-ofi" etiqueta="Oficio de comisión" obligatorio error={errores.oficio} ancho={f.modo === 'vigencia'}>
              <input {...aria('mv-ofi', errores.oficio)} className="in mono" placeholder="Ej. OF-CGOFP/2026/131" maxLength={60} value={f.oficio} onChange={(e) => cambiar('oficio', e.target.value)} />
            </Campo>
          </>
        )}
        {f.modo === 'enviar' && (
          <Campo id="mv-cmot" etiqueta="Motivo">
            <input id="mv-cmot" className="in" placeholder="Opcional" maxLength={240} value={f.motivo} onChange={(e) => cambiar('motivo', e.target.value)} />
          </Campo>
        )}
        {f.modo === 'prorrogar' && (
          <>
            <Campo id="mv-nfin" etiqueta="Nueva fecha de término" obligatorio error={errores.nuevoFin}>
              <input {...aria('mv-nfin', errores.nuevoFin)} className="in" type="date" value={f.nuevoFin} onChange={(e) => cambiar('nuevoFin', e.target.value)} />
            </Campo>
            <Campo id="mv-ofi" etiqueta="Oficio de prórroga" obligatorio error={errores.oficio}>
              <input {...aria('mv-ofi', errores.oficio)} className="in mono" placeholder="Ej. OF-CGOFP/2026/140" maxLength={60} value={f.oficio} onChange={(e) => cambiar('oficio', e.target.value)} />
            </Campo>
          </>
        )}
        {f.modo === 'concluir' && (
          <>
            <Campo id="mv-fc" etiqueta="Fecha de conclusión" obligatorio error={errores.fecha}>
              <input {...aria('mv-fc', errores.fecha)} className="in" type="date" value={f.fecha} onChange={(e) => cambiar('fecha', e.target.value)} />
            </Campo>
            <Campo etiqueta="Qué pasará">
              <p className="og-p-txt">
                {c.coordinacion === COORDINACION_PROPIA
                  ? 'Regresa a su plaza en CGOFP con estatus Activo.'
                  : `Regresa a ${coordinacion(c.coordinacion)?.nombre ?? c.coordinacion} y deja de contar como comisionado recibido. Su expediente se conserva.`}
              </p>
            </Campo>
          </>
        )}
      </div>
    </>
  );
}
