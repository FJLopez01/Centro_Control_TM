import { ShieldCheck } from 'lucide-react';
import { ESCALONES_SUGERIDOS, GRADOS_ACADEMICOS, GRADOS_MILITARES, NIVELES_SALARIALES, type NivelSalarial } from '../catalogos';
import { limpiar } from '../reglas';
import type { PropsPaso } from './props';
import { Campo, Segmento, Selector, aria } from './campos';

export function PasoLaboral({ f, errores, cambiar }: PropsPaso) {
  const militar = f.tipoPersonal === 'Militar';
  const civil = f.tipoPersonal === 'Civil';
  const generoGrado = f.genero || 'X';
  const academicos = GRADOS_ACADEMICOS.filter((g) => g[generoGrado]);

  return (
    <div className="md-sec">
      <div className="fg">
        <Campo id="rg-fi" etiqueta="Fecha de ingreso a Tren Maya" obligatorio error={errores.fechaIngreso}>
          <input {...aria('rg-fi', errores.fechaIngreso)} className="in num" type="date" value={f.fechaIngreso} onChange={(e) => cambiar('fechaIngreso', e.target.value)} />
        </Campo>
        <Campo etiqueta="Tipo de personal" obligatorio error={errores.tipoPersonal}>
          <Segmento etiqueta="Tipo de personal" valor={f.tipoPersonal} opciones={[{ valor: 'Civil', etiqueta: 'Civil' }, { valor: 'Militar', etiqueta: 'Militar' }]} alElegir={(v) => cambiar('tipoPersonal', v)} />
        </Campo>
        <Campo etiqueta="Tipo de contrato" obligatorio error={errores.contrato}>
          <Segmento etiqueta="Tipo de contrato" valor={f.contrato} opciones={[{ valor: 'Estructural', etiqueta: 'Estructural' }, { valor: 'Eventual', etiqueta: 'Eventual' }]} alElegir={(v) => cambiar('contrato', v)} />
        </Campo>
        <Campo id="rg-niv" etiqueta="Nivel salarial" obligatorio error={errores.nivel}>
          <Selector {...aria('rg-niv', errores.nivel)} value={f.nivel} onChange={(e) => cambiar('nivel', e.target.value as NivelSalarial | '')}>
            <option value="">Selecciona el nivel</option>
            {NIVELES_SALARIALES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Selector>
        </Campo>
        <Campo
          id={f.tipoPersonal ? 'rg-grado' : undefined}
          etiqueta={militar ? 'Grado (Guardia Nacional)' : civil ? 'Grado académico' : 'Grado / Grado académico'}
          obligatorio
          error={errores.grado}
          ancho
          pista={civil ? (f.genero ? `Adaptado al género capturado en el paso 1 (${f.genero === 'F' ? 'femenino' : 'masculino'}).` : 'Sin género capturado: puedes elegir Mtro./Mtra. o Dr./Dra.') : undefined}
        >
          {!f.tipoPersonal && <div className="pu-wait sm">Elige el tipo de personal: el grado cambia entre militar y académico.</div>}
          {militar && (
            <Selector {...aria('rg-grado', errores.grado)} value={f.grado} onChange={(e) => cambiar('grado', e.target.value)}>
              <option value="">Selecciona el grado de Guardia Nacional</option>
              {GRADOS_MILITARES.map((g) => (
                <optgroup key={g.grupo} label={g.grupo}>
                  {g.grados.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Selector>
          )}
          {civil && (
            <Selector {...aria('rg-grado', errores.grado)} value={f.grado} onChange={(e) => cambiar('grado', e.target.value)}>
              <option value="">Selecciona el grado académico</option>
              {academicos.map((g) => (
                <option key={g.valor} value={g.valor}>
                  {g[generoGrado]}
                </option>
              ))}
            </Selector>
          )}
        </Campo>
        {militar && (
          <div className="mil w2">
            <span className="mil-k">
              <ShieldCheck size={14} strokeWidth={2.2} aria-hidden="true" />
              Exclusivo de personal militar
            </span>
            <div className="fg">
              <Campo id="rg-esc" etiqueta="Escalón" obligatorio error={errores.escalon}>
                <input {...aria('rg-esc', errores.escalon)} className="in mono" list="rg-esc-l" maxLength={24} autoComplete="off" placeholder="Ej. 3/O. ELN. 2024" value={f.escalon} onChange={(e) => cambiar('escalon', limpiar.escalon(e.target.value))} />
                <datalist id="rg-esc-l">
                  {ESCALONES_SUGERIDOS.map((e) => (
                    <option key={e} value={e} />
                  ))}
                </datalist>
              </Campo>
              <Campo id="rg-mat" etiqueta="Matrícula militar" obligatorio error={errores.matricula} pista="Folio asignado por DEFENSA en la Cartilla del Servicio Militar Nacional.">
                <input {...aria('rg-mat', errores.matricula)} className="in mono" maxLength={12} autoComplete="off" spellCheck={false} placeholder="Folio de la Cartilla del SMN" value={f.matricula} onChange={(e) => cambiar('matricula', limpiar.matricula(e.target.value))} />
              </Campo>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
