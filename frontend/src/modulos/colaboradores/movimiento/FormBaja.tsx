import { Campo, Selector, aria } from '../alta/campos';
import { MOTIVOS_BAJA, consecuenciasBaja, type CapturaBaja, type ErroresMovimiento } from '../reglasMovimientos';
import type { Colaborador } from '../tipos';

interface Props {
  readonly c: Colaborador;
  readonly f: CapturaBaja;
  readonly errores: ErroresMovimiento;
  readonly cambiar: <K extends keyof CapturaBaja>(campo: K, valor: CapturaBaja[K]) => void;
}

export function FormBaja({ c, f, errores, cambiar }: Props) {
  return (
    <>
      <div className="mv-crit">
        <span className="mv-crit-ic" aria-hidden="true">
          !
        </span>
        <div>
          <b>Movimiento crítico</b>
          <span>La baja cambia el estatus del colaborador y libera su plaza. Revisa los datos con cuidado.</span>
        </div>
      </div>
      <div className="fg">
        <Campo id="mv-bm" etiqueta="Motivo de la baja" obligatorio error={errores.motivo}>
          <Selector {...aria('mv-bm', errores.motivo)} value={f.motivo} onChange={(e) => cambiar('motivo', e.target.value)}>
            <option value="">Selecciona el motivo</option>
            {MOTIVOS_BAJA.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo id="mv-bf" etiqueta="Fecha efectiva" obligatorio error={errores.fecha}>
          <input {...aria('mv-bf', errores.fecha)} className="in" type="date" value={f.fecha} onChange={(e) => cambiar('fecha', e.target.value)} />
        </Campo>
        <Campo id="mv-obs" etiqueta="Observaciones" ancho>
          <input id="mv-obs" className="in" placeholder="Opcional" maxLength={240} value={f.observaciones} onChange={(e) => cambiar('observaciones', e.target.value)} />
        </Campo>
      </div>
      <div className="mv-cons">
        <span className="lb">Qué pasará al confirmar</span>
        <ul>
          {consecuenciasBaja(c).map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </div>
    </>
  );
}
