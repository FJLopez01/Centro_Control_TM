import { useEffect, useMemo, useState } from 'react';
import { useBlocker } from 'react-router';
import { useServicios } from '../../../servicios/ServiciosContexto';
import { ORGANIGRAMA, type Estructura } from '../catalogos';
import {
  HIJO,
  agregarAlBorrador,
  ajustarCaptura,
  cambiarCorto,
  cambiarPlazas,
  cambiarTipoPlaza,
  cambiosBorrador,
  capturaEstructuraInicial,
  erroresBorrador,
  erroresCaptura,
  quitarNuevo,
  renombrar,
  restablecer,
  type Borrador,
  type CapturaEstructura,
  type Resultado,
  type TipoAgregable,
} from '../reglasEstructura';
import type { Colaborador } from '../tipos';
import type { Confirmacion } from './ConfirmarEstructura';
import type { AccionesEditor } from './EditorNodo';

interface Opciones {
  readonly ocupantes: ReadonlyMap<string, readonly Colaborador[]>;
  readonly seleccionado: string | null;
  /** Elige un nodo (sin alternar) y abre sus ancestros; null cierra el detalle. */
  readonly elegir: (id: string | null) => void;
  /** Abre las ramas indicadas (nodos recién agregados). */
  readonly abrir: (ids: readonly string[]) => void;
  readonly avisar: (texto: string) => void;
  readonly alGuardar: (colaboradores: readonly Colaborador[]) => void;
}

/**
 * Estado del modo edición de la estructura: un borrador sobre la estructura vigente,
 * el alta de unidades o puestos, la revisión y el guardado a través del servicio.
 */
export function useEdicionEstructura({ ocupantes, seleccionado, elegir, abrir, avisar, alGuardar }: Opciones) {
  const { colaboradores: servicio } = useServicios();
  const [vigente, setVigente] = useState<Estructura>(() => ({ ...ORGANIGRAMA }));
  const [borrador, setBorrador] = useState<Borrador | null>(null);
  const [errorPlazas, setErrorPlazas] = useState<{ id: string; mensaje: string } | null>(null);
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [captura, setCaptura] = useState<CapturaEstructura | null>(null);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  const [confirmado, setConfirmado] = useState(false);
  const [faltaConfirmar, setFaltaConfirmar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState('');

  const activo = borrador !== null;
  const cambios = useMemo(() => (borrador ? cambiosBorrador(vigente, borrador, ocupantes) : []), [borrador, vigente, ocupantes]);
  const errores = useMemo(() => (borrador ? erroresBorrador(borrador) : {}), [borrador]);
  const erroresVisibles = useMemo(
    () => (mostrarErrores ? errores : seleccionado && errores[seleccionado] ? { [seleccionado]: errores[seleccionado] } : {}),
    [errores, mostrarErrores, seleccionado],
  );

  // Salir de la página con cambios sin guardar pide confirmación (los filtros solo cambian la consulta de la URL).
  const pendiente = activo && cambios.length > 0 && !guardando;
  const bloqueo = useBlocker(({ currentLocation, nextLocation }) => pendiente && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (bloqueo.state === 'blocked') setConfirmacion('salir');
  }, [bloqueo.state]);
  useEffect(() => {
    if (!pendiente) return;
    const avisarCierre = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisarCierre);
    return () => window.removeEventListener('beforeunload', avisarCierre);
  }, [pendiente]);

  const editar = (f: (b: Borrador) => Borrador) => {
    setBorrador((b) => (b ? f(b) : b));
    setErrorPlazas(null);
  };
  const conResultado = (id: string, r: Resultado) => {
    const nuevo = r.borrador;
    if (nuevo) editar(() => nuevo);
    else setErrorPlazas({ id, mensaje: r.error });
  };

  function entrar() {
    setBorrador({ ...vigente });
    setMostrarErrores(false);
    setErrorPlazas(null);
  }
  /** Sale del modo edición; si se descartó, el nodo nuevo elegido deja de existir. */
  function cerrarEdicion(guardado = false) {
    setBorrador(null);
    setConfirmacion(null);
    setMostrarErrores(false);
    setErrorPlazas(null);
    if (!guardado && seleccionado && !vigente[seleccionado]) elegir(null);
  }
  function salir() {
    if (cambios.length) setConfirmacion('salir');
    else cerrarEdicion();
  }

  const acciones: AccionesEditor = {
    elegir,
    renombrar: (id, v) => editar((b) => renombrar(b, id, v)),
    cambiarCorto: (id, v) => editar((b) => cambiarCorto(b, id, v)),
    cambiarTipo: (id, t) => borrador && conResultado(id, cambiarTipoPlaza(borrador, vigente, id, t, ocupantes)),
    cambiarPlazas: (id, d) => borrador && conResultado(id, cambiarPlazas(borrador, id, d, ocupantes)),
    restablecer: (id) => editar((b) => restablecer(b, vigente, id)),
    quitar: (id) => {
      const nombre = borrador?.[id]?.nombre ?? '';
      editar((b) => quitarNuevo(b, vigente, id));
      elegir(null);
      avisar(`Se quitó «${nombre}» del borrador`);
    },
    agregar: (padre) => abrirAgregar(padre),
  };

  /** Abre el alta dentro de una unidad (su nivel inferior) o, sin unidad, como puesto. */
  function abrirAgregar(padre?: string) {
    if (!borrador) return;
    const p = padre ? borrador[padre] : seleccionado ? borrador[seleccionado] : undefined;
    const tipo: TipoAgregable = (padre && p ? HIJO[p.tipo] : null) ?? 'pu';
    const dentro = p && HIJO[p.tipo] === tipo ? p.id : '';
    setCaptura(capturaEstructuraInicial(tipo, dentro));
  }
  function enviarAgregar() {
    if (!borrador || !captura) return;
    if (Object.keys(erroresCaptura(borrador, captura)).length) {
      setCaptura({ ...captura, intentado: true });
      return;
    }
    const { borrador: nuevo, ids } = agregarAlBorrador(borrador, captura);
    setBorrador(nuevo);
    setCaptura(null);
    abrir(ids);
    elegir(ids[ids.length - 1] ?? null);
    avisar(`«${captura.nombre.trim()}» se agregó al borrador`);
  }

  /** Revisa: si hay nombres por corregir los marca y lleva al primero; si no, pide confirmar. */
  function revisar() {
    const primero = Object.keys(errores)[0];
    setConfirmacion(null);
    if (primero) {
      if (bloqueo.state === 'blocked') bloqueo.reset();
      setMostrarErrores(true);
      elegir(primero);
      const n = Object.keys(errores).length;
      avisar(`Corrige ${n === 1 ? 'el nombre marcado' : `los ${n} nombres marcados`} antes de guardar`);
      return;
    }
    setConfirmado(false);
    setFaltaConfirmar(false);
    setErrorGuardar('');
    setConfirmacion('guardar');
  }

  async function guardar() {
    if (!borrador || guardando) return;
    if (!confirmado) return setFaltaConfirmar(true);
    setGuardando(true);
    setErrorGuardar('');
    try {
      const r = await servicio.guardarEstructura(borrador);
      if (!r.ok) return setErrorGuardar(r.mensaje);
      const n = cambios.length;
      setVigente({ ...ORGANIGRAMA });
      alGuardar(r.colaboradores);
      cerrarEdicion(true);
      avisar(`Estructura orgánica actualizada · ${n} ${n === 1 ? 'cambio guardado' : 'cambios guardados'}`);
      if (bloqueo.state === 'blocked') bloqueo.proceed();
    } catch {
      setErrorGuardar('No se pudo guardar. Revisa tu conexión y vuelve a intentarlo.');
    } finally {
      setGuardando(false);
    }
  }

  function descartar() {
    const saliendo = confirmacion === 'salir';
    if (saliendo) cerrarEdicion();
    else {
      setBorrador({ ...vigente });
      setConfirmacion(null);
      setMostrarErrores(false);
      if (seleccionado && !vigente[seleccionado]) elegir(null);
    }
    avisar('Se descartaron los cambios del borrador');
    if (bloqueo.state === 'blocked') bloqueo.proceed();
  }

  function cancelarConfirmacion() {
    if (guardando) return;
    setConfirmacion(null);
    if (bloqueo.state === 'blocked') bloqueo.reset();
  }

  return {
    vigente,
    borrador,
    activo,
    cambios,
    errores,
    erroresVisibles,
    errorPlazas,
    captura,
    confirmacion,
    confirmado,
    faltaConfirmar,
    guardando,
    errorGuardar,
    entrar,
    salir,
    acciones,
    abrirAgregar,
    cambiarCaptura: (cambio: Partial<CapturaEstructura>) => setCaptura((a) => (a && borrador ? ajustarCaptura(borrador, a, cambio) : a)),
    cerrarAgregar: () => setCaptura(null),
    enviarAgregar,
    revisar,
    pedirDescartar: () => setConfirmacion('descartar'),
    guardar,
    descartar,
    cancelarConfirmacion,
    alternarConfirmado: () => {
      setConfirmado((v) => !v);
      setFaltaConfirmar(false);
    },
  };
}
