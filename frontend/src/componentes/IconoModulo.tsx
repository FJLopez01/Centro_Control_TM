import { Flag, Sun, UsersRound, type LucideProps } from 'lucide-react';
import type { ModuloId } from '../config/modulos';

const ICONOS = { colaboradores: UsersRound, vacaciones: Sun, incidencias: Flag } as const;

export function IconoModulo({ id, ...props }: { id: ModuloId } & LucideProps) {
  const Icono = ICONOS[id];
  return <Icono aria-hidden="true" {...props} />;
}
