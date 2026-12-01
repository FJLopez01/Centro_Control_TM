import { CalendarDays, ClipboardList, Users, type LucideIcon } from "lucide-react";

export type Modulo = {
  /** Debe coincidir con la clave del módulo en core.permiso y core.parametro.modulos_activos. */
  id: "colaboradores" | "vacaciones" | "incidencias";
  nombre: string;
  descripcion: string;
  ruta: string;
  icono: LucideIcon;
};

export const MODULOS: Modulo[] = [
  {
    id: "colaboradores",
    nombre: "Colaboradores",
    descripcion: "Directorio, expedientes, movimientos y comisiones del personal.",
    ruta: "/colaboradores",
    icono: Users,
  },
  {
    id: "vacaciones",
    nombre: "Vacaciones",
    descripcion: "Programa anual, periodos, modificaciones y reportes.",
    ruta: "/vacaciones",
    icono: CalendarDays,
  },
  {
    id: "incidencias",
    nombre: "Incidencias",
    descripcion: "Registro y seguimiento de incidencias del personal.",
    ruta: "/incidencias",
    icono: ClipboardList,
  },
];
