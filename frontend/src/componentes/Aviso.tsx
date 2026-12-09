import { Check } from 'lucide-react';
import { Capa } from './Capa';

/** Confirmación flotante breve (se anuncia a lectores de pantalla). */
export function Aviso({ texto }: { texto: string }) {
  return (
    <Capa>
    <div className="toast" role="status" aria-live="polite">
      <span className="tk" aria-hidden="true">
        <Check size={16} strokeWidth={2.6} />
      </span>
      {texto}
    </div>
    </Capa>
  );
}
