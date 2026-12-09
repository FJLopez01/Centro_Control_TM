import { useState, type ChangeEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DOCUMENTOS, ESCALONES_SUGERIDOS, GRADOS_ACADEMICOS, GRADOS_MILITARES, type DocumentoId } from '../catalogos';
import { Campo, Selector, aria } from '../alta/campos';
import { limpiar } from '../reglas';
import type { Colaborador } from '../tipos';
import type { CapturaInformacion, ErroresMovimiento } from '../reglasMovimientos';

const MAX_DOC = 10 * 1024 * 1024;

interface Props {
  readonly c: Colaborador;
  readonly f: CapturaInformacion;
  readonly errores: ErroresMovimiento;
  readonly cambiar: <K extends keyof CapturaInformacion>(campo: K, valor: CapturaInformacion[K]) => void;
}

/** Contacto, grado y documentos del expediente. Los datos de identidad no se editan aquí. */
export function FormInformacion({ c, f, errores, cambiar }: Props) {
  const militar = c.tipoPersonal === 'Militar';
  const academicos = GRADOS_ACADEMICOS.filter((g) => g[c.genero]);
  const [errorDoc, setErrorDoc] = useState<Partial<Record<DocumentoId, string>>>({});

  function adjuntar(id: DocumentoId, e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!/^(application\/pdf|image\/(jpeg|png))$/.test(archivo.type)) return setErrorDoc((x) => ({ ...x, [id]: 'Adjunta un PDF, JPG o PNG.' }));
    if (archivo.size > MAX_DOC) return setErrorDoc((x) => ({ ...x, [id]: 'El archivo supera 10 MB.' }));
    setErrorDoc((x) => ({ ...x, [id]: '' }));
    cambiar('documentos', { ...f.documentos, [id]: archivo.name });
  }

  return (
    <div className="fg">
      <Campo id="mv-tel" etiqueta="Teléfono" obligatorio error={errores.telefono}>
        <input {...aria('mv-tel', errores.telefono)} className="in num" inputMode="tel" maxLength={10} value={f.telefono} onChange={(e) => cambiar('telefono', limpiar.telefono(e.target.value))} />
      </Campo>
      <Campo id="mv-mail" etiqueta="Correo electrónico" obligatorio error={errores.correo}>
        <input {...aria('mv-mail', errores.correo)} className="in" type="email" value={f.correo} onChange={(e) => cambiar('correo', limpiar.correo(e.target.value))} />
      </Campo>
      <Campo id="mv-grado" etiqueta={militar ? 'Grado (Guardia Nacional)' : 'Grado académico'} obligatorio error={errores.grado} ancho>
        <Selector {...aria('mv-grado', errores.grado)} value={f.grado} onChange={(e) => cambiar('grado', e.target.value)}>
          <option value="">{militar ? 'Selecciona el grado de Guardia Nacional' : 'Selecciona el grado académico'}</option>
          {militar
            ? GRADOS_MILITARES.map((g) => (
                <optgroup key={g.grupo} label={g.grupo}>
                  {g.grados.map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </optgroup>
              ))
            : academicos.map((g) => (
                <option key={g.valor} value={g.valor}>
                  {g[c.genero]}
                </option>
              ))}
        </Selector>
      </Campo>
      {militar && (
        <div className="mil w2">
          <span className="mil-k">
            <ShieldCheck size={14} strokeWidth={2.2} aria-hidden="true" />
            Exclusivo de personal militar
          </span>
          <div className="fg">
            <Campo id="mv-esc" etiqueta="Escalón" obligatorio error={errores.escalon}>
              <input {...aria('mv-esc', errores.escalon)} className="in mono" list="mv-esc-l" maxLength={24} value={f.escalon} onChange={(e) => cambiar('escalon', limpiar.escalon(e.target.value))} />
              <datalist id="mv-esc-l">
                {ESCALONES_SUGERIDOS.map((x) => (
                  <option key={x} value={x} />
                ))}
              </datalist>
            </Campo>
            <Campo id="mv-mat" etiqueta="Matrícula militar" obligatorio error={errores.matricula}>
              <input {...aria('mv-mat', errores.matricula)} className="in mono" maxLength={12} value={f.matricula} onChange={(e) => cambiar('matricula', limpiar.matricula(e.target.value))} />
            </Campo>
          </div>
        </div>
      )}
      <Campo etiqueta="Documentación del expediente" ancho>
        <div className="mv-docs">
          {DOCUMENTOS.map((d) => {
            const v = f.documentos[d.id];
            const cambio = v !== c.documentos[d.id];
            return (
              <div key={d.id} className={`mv-doc${v ? ' ok' : ''}${cambio ? ' chg' : ''}`}>
                <i aria-hidden="true" />
                <span className="mv-doc-t">
                  <b>{d.nombre}</b>
                  <small>{v || 'Pendiente'}</small>
                  {errorDoc[d.id] && <span className="fe" role="alert">{errorDoc[d.id]}</span>}
                </span>
                {v ? (
                  <button className="pill-btn ghost" type="button" aria-label={`Quitar ${d.nombre}`} onClick={() => cambiar('documentos', { ...f.documentos, [d.id]: '' })}>
                    Quitar
                  </button>
                ) : (
                  <label className="pill-btn ghost">
                    <input type="file" accept=".pdf,image/jpeg,image/png" className="sr" aria-label={`Adjuntar ${d.nombre}`} onChange={(e) => adjuntar(d.id, e)} />
                    Adjuntar
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </Campo>
    </div>
  );
}
