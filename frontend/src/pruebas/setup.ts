import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { aplicarEstructura } from '../modulos/colaboradores/catalogos';

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  localStorage.clear();
  // El catálogo vive en memoria del módulo: cada prueba parte de la estructura base.
  aplicarEstructura(null);
});

// jsdom no implementa matchMedia; las pruebas corren como «menos movimiento» para no esperar animaciones.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
});
