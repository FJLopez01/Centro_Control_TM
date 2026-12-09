import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** Monta paneles flotantes (diálogos, avisos) sobre toda la página, fuera del contexto de apilamiento del módulo. */
export function Capa({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}
