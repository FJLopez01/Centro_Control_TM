import { useState, type ChangeEvent } from 'react';
import { FileText } from 'lucide-react';
import { DOCUMENTOS, type DocumentoId } from '../catalogos';
import type { PropsPaso } from './props';

const MAX_DOC = 10 * 1024 * 1024;

export function PasoExpediente({ f, cambiar }: PropsPaso) {
  const [error, setError] = useState<Partial<Record<DocumentoId, string>>>({});
  const adjuntos = DOCUMENTOS.filter((d) => f.documentos[d.id]).length;

  function adjuntar(id: DocumentoId, e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (!/^(application\/pdf|image\/(jpeg|png))$/.test(archivo.type)) return setError((x) => ({ ...x, [id]: 'Adjunta un PDF, JPG o PNG.' }));
    if (archivo.size > MAX_DOC) return setError((x) => ({ ...x, [id]: 'El archivo supera 10 MB.' }));
    setError((x) => ({ ...x, [id]: '' }));
    cambiar('documentos', { ...f.documentos, [id]: archivo.name });
  }

  return (
    <div className="md-sec">
      <div className="opt-note">
        <b>Opcional en el alta.</b> Puedes guardar sin documentos y completarlos después desde el expediente. Adjuntos:{' '}
        <span className="num">
          {adjuntos} de {DOCUMENTOS.length}
        </span>
        .
      </div>
      <div className="docs">
        {DOCUMENTOS.map((d) => {
          const archivo = f.documentos[d.id];
          return (
            <div key={d.id} className={`doc${archivo ? ' ok' : ''}`}>
              <span className="doc-i" aria-hidden="true">
                <FileText size={18} strokeWidth={2} />
              </span>
              <span className="doc-t">
                <b>{d.nombre}</b>
                <small>{archivo || 'Sin archivo'}</small>
                {error[d.id] && <span className="fe" role="alert">{error[d.id]}</span>}
              </span>
              {archivo ? (
                <button className="pill-btn ghost" type="button" aria-label={`Quitar ${d.nombre}`} onClick={() => cambiar('documentos', { ...f.documentos, [d.id]: '' })}>
                  Quitar
                </button>
              ) : (
                <label className="pill-btn">
                  <input type="file" accept=".pdf,image/jpeg,image/png" className="sr" aria-label={`Adjuntar ${d.nombre}`} onChange={(e) => adjuntar(d.id, e)} />
                  Adjuntar
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
