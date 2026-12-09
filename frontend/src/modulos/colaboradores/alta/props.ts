import type { Colaborador, ErroresAlta, FormularioAlta } from '../tipos';

export interface PropsPaso {
  readonly f: FormularioAlta;
  /** Errores visibles del paso (solo después de intentar avanzar). */
  readonly errores: ErroresAlta;
  readonly cambiar: <K extends keyof FormularioAlta>(campo: K, valor: FormularioAlta[K]) => void;
  readonly colaboradores: readonly Colaborador[];
}
