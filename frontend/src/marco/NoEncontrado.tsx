import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useTituloDocumento } from '../componentes/TituloDocumento';

export function NoEncontrado() {
  useTituloDocumento('Página no encontrada');
  return (
    <main className="no-ruta">
      <span className="c-eyebrow" style={{ color: 'var(--color-tinta-3)' }}>
        Error 404
      </span>
      <h1>Esta página no existe.</h1>
      <p>La dirección puede estar incompleta o la sección cambió de lugar.</p>
      <Link className="c-home" to="/">
        <ArrowLeft size={16} strokeWidth={2.2} aria-hidden="true" />
        Menú de bienvenida
      </Link>
    </main>
  );
}
