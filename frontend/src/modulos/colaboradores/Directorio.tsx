import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus, Search, X } from 'lucide-react';
import { Aviso } from '../../componentes/Aviso';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { useMenosMovimiento, useTemporizadores } from '../../utilidades/movimiento';
import { DENOMINACIONES, DIRECCIONES, SEDES, direccion, type Denominacion, type DireccionId, type Sede } from './catalogos';
import { Expediente } from './Expediente';
import { MenuFiltro } from './MenuFiltro';
import { Paginacion } from './Paginacion';
import {
  ETIQUETA_ESTATUS,
  FILTROS_VACIOS,
  POR_PAGINA,
  conteoFaceta,
  filtrarDirectorio,
  ordenarDirectorio,
  totalPaginas,
} from './reglas';
import { TarjetaCredencial } from './TarjetaCredencial';
import type { Colaborador, Estatus, FiltrosDirectorio } from './tipos';
import { useColaboradores } from './useColaboradores';
import { ModalAlta } from './alta/ModalAlta';
import './colaboradores.css';

/** Parámetros de la URL: los filtros sobreviven a recargas y al botón Atrás. */
const PARAM = { busqueda: 'q', estatus: 'estatus', direccion: 'dir', sede: 'sede', denominacion: 'den', pagina: 'pagina' } as const;
const ESTATUS: readonly Estatus[] = ['act', 'com', 'baja'];

function deLista<T extends string>(valor: string | null, permitidos: readonly T[]): T | '' {
  return valor && (permitidos as readonly string[]).includes(valor) ? (valor as T) : '';
}

function leerFiltros(p: URLSearchParams): FiltrosDirectorio {
  return {
    busqueda: p.get(PARAM.busqueda) ?? '',
    estatus: deLista<Estatus>(p.get(PARAM.estatus), ESTATUS),
    direccion: deLista<DireccionId>(p.get(PARAM.direccion), DIRECCIONES.map((d) => d.id)),
    sede: deLista<Sede>(p.get(PARAM.sede), SEDES),
    denominacion: deLista<Denominacion>(p.get(PARAM.denominacion), DENOMINACIONES),
  };
}

export function Directorio() {
  useTituloDocumento('Directorio · Colaboradores');
  const { estado, reintentar, agregar } = useColaboradores();
  const [params, setParams] = useSearchParams();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();
  const rejilla = useRef<HTMLElement>(null);
  const barra = useRef<HTMLElement>(null);

  const [seleccionado, setSeleccionado] = useState<string | null>(null);
  const [altaAbierta, setAltaAbierta] = useState(false);
  const [nuevoId, setNuevoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Se marca al pedir otra página; el desplazamiento ocurre cuando la nueva página ya está en pantalla. */
  const desplazarPendiente = useRef(false);

  const filtros = useMemo(() => leerFiltros(params), [params]);
  const lista = estado.fase === 'listo' ? estado.lista : [];
  const ordenada = useMemo(() => ordenarDirectorio(lista), [lista]);
  const resultado = useMemo(() => filtrarDirectorio(ordenada, filtros), [ordenada, filtros]);
  const paginas = totalPaginas(resultado.length);
  const pagina = Math.min(Math.max(1, Number(params.get(PARAM.pagina)) || 1), paginas);
  const visibles = resultado.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);

  // Al cambiar de página: desplazamiento suave al inicio de la rejilla y foco en la primera credencial.
  useEffect(() => {
    if (!desplazarPendiente.current || !rejilla.current) return;
    desplazarPendiente.current = false;
    const fija = barra.current && getComputedStyle(barra.current).position === 'sticky' ? barra.current.offsetHeight + 28 : 24;
    const top = rejilla.current.getBoundingClientRect().top + window.scrollY - fija;
    window.scrollTo({ top: Math.max(0, top), behavior: reducido ? 'auto' : 'smooth' });
    rejilla.current.querySelector<HTMLElement>('.cr')?.focus({ preventScroll: true });
  }, [pagina, reducido]);

  /** Cualquier cambio de búsqueda o filtro regresa a la página 1. */
  function filtrar(cambios: Partial<Record<keyof FiltrosDirectorio, string>>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(cambios) as [keyof FiltrosDirectorio, string][]) {
          if (v) n.set(PARAM[k], v);
          else n.delete(PARAM[k]);
        }
        n.delete(PARAM.pagina);
        return n;
      },
      { replace: true },
    );
  }
  const limpiarTodo = () => filtrar({ ...FILTROS_VACIOS });

  function irAPagina(n: number) {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      if (n > 1) p.set(PARAM.pagina, String(n));
      else p.delete(PARAM.pagina);
      return p;
    });
    desplazarPendiente.current = true;
  }

  function alGuardar(c: Colaborador) {
    agregar(c);
    setAltaAbierta(false);
    // Sin filtros, en la página donde quedó la nueva credencial según el orden del directorio.
    const posicion = ordenarDirectorio([c, ...lista]).findIndex((x) => x.id === c.id);
    const destino = Math.floor(posicion / POR_PAGINA) + 1;
    setParams(destino > 1 ? new URLSearchParams({ [PARAM.pagina]: String(destino) }) : new URLSearchParams(), { replace: true });
    desplazarPendiente.current = true;
    setNuevoId(c.id);
    setAviso(`${c.nombre.split(' ')[0]} ${c.apellidoPaterno} se agregó al directorio`);
    despues(3200, () => setNuevoId(null));
    despues(4200, () => setAviso(null));
  }

  const conteo = {
    estatus: conteoFaceta(ordenada, filtros, 'estatus'),
    direccion: conteoFaceta(ordenada, filtros, 'direccion'),
    sede: conteoFaceta(ordenada, filtros, 'sede'),
    denominacion: conteoFaceta(ordenada, filtros, 'denominacion'),
  };
  const chips: { etiqueta: string; valor: string; quitar: () => void }[] = [];
  if (filtros.busqueda.trim()) chips.push({ etiqueta: 'Búsqueda', valor: `«${filtros.busqueda.trim()}»`, quitar: () => filtrar({ busqueda: '' }) });
  if (filtros.estatus) chips.push({ etiqueta: 'Estatus', valor: ETIQUETA_ESTATUS[filtros.estatus], quitar: () => filtrar({ estatus: '' }) });
  if (filtros.direccion) chips.push({ etiqueta: 'Dirección', valor: direccion(filtros.direccion).corto, quitar: () => filtrar({ direccion: '' }) });
  if (filtros.sede) chips.push({ etiqueta: 'Sede', valor: filtros.sede, quitar: () => filtrar({ sede: '' }) });
  if (filtros.denominacion) chips.push({ etiqueta: 'Denominación', valor: filtros.denominacion, quitar: () => filtrar({ denominacion: '' }) });

  const expediente = seleccionado ? lista.find((c) => c.id === seleccionado) : undefined;

  return (
    <>
      <section className="c-fbar dx-bar up d5" aria-label="Controles del directorio" ref={barra}>
        <div className="c-frow">
          <label className="dx-q">
            <Search size={18} strokeWidth={2.2} color="#5E5A63" aria-hidden="true" />
            <input
              type="search"
              placeholder="Buscar por nombre, N.º, CURP o puesto…"
              aria-label="Buscar colaborador"
              value={filtros.busqueda}
              onChange={(e) => filtrar({ busqueda: e.target.value })}
            />
            {filtros.busqueda && (
              <button type="button" aria-label="Borrar búsqueda" onClick={() => filtrar({ busqueda: '' })}>
                <X size={12} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          <MenuFiltro
            etiqueta="Dirección"
            todas="Todas"
            valor={filtros.direccion}
            total={conteo.direccion.get('') ?? 0}
            opciones={DIRECCIONES.map((d) => ({ valor: d.id, etiqueta: d.corto, cantidad: conteo.direccion.get(d.id) ?? 0 }))}
            alElegir={(v) => filtrar({ direccion: v })}
          />
          <MenuFiltro
            etiqueta="Sede"
            todas="Todas"
            valor={filtros.sede}
            total={conteo.sede.get('') ?? 0}
            opciones={SEDES.map((s) => ({ valor: s, etiqueta: s, cantidad: conteo.sede.get(s) ?? 0 }))}
            alElegir={(v) => filtrar({ sede: v })}
          />
          <MenuFiltro
            etiqueta="Denominación"
            todas="Todas"
            valor={filtros.denominacion}
            total={conteo.denominacion.get('') ?? 0}
            opciones={DENOMINACIONES.map((d) => ({ valor: d, etiqueta: d, cantidad: conteo.denominacion.get(d) ?? 0 }))}
            alElegir={(v) => filtrar({ denominacion: v })}
          />
          <button className="dx-new" type="button" onClick={() => setAltaAbierta(true)} disabled={estado.fase !== 'listo'}>
            <span className="pl" aria-hidden="true">
              <Plus size={16} strokeWidth={2.6} />
            </span>
            Nuevo colaborador
          </button>
        </div>
        <div className="c-frow justify-between">
          <div className="dx-st" role="group" aria-label="Filtrar por estatus">
            {(['', ...ESTATUS] as const).map((e) => {
              const on = filtros.estatus === e;
              return (
                <button key={e || 'all'} className={`${e || 'all'}${on ? ' on' : ''}`} type="button" aria-pressed={on} onClick={() => filtrar({ estatus: e })}>
                  <i aria-hidden="true" />
                  {e ? ETIQUETA_ESTATUS[e] : 'Todos'}
                  <em>{conteo.estatus.get(e) ?? 0}</em>
                </button>
              );
            })}
          </div>
          <div className="c-crit" aria-live="polite">
            <span className="dx-count num">
              {resultado.length === lista.length ? `${lista.length} colaboradores` : `${resultado.length} de ${lista.length} colaboradores`}
            </span>
            {paginas > 1 && (
              <span className="pg-top">
                Página {pagina} de {paginas}
              </span>
            )}
            {chips.map((ch) => (
              <span key={ch.etiqueta} className="chip">
                <small>{ch.etiqueta}</small>
                {ch.valor}
                <button type="button" aria-label={`Quitar filtro ${ch.etiqueta}`} onClick={ch.quitar}>
                  <X size={12} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </span>
            ))}
            {chips.length > 0 && (
              <button className="c-clear" type="button" onClick={limpiarTodo}>
                Limpiar
              </button>
            )}
          </div>
        </div>
      </section>

      {estado.fase === 'cargando' && (
        <section className="cr-grid" aria-label="Cargando directorio" aria-busy="true">
          {Array.from({ length: POR_PAGINA }, (_, i) => (
            <div key={i} className="cr-sk" />
          ))}
        </section>
      )}

      {estado.fase === 'error' && (
        <section className="empty" role="alert">
          <span className="eo" aria-hidden="true" />
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin conexión</span>
          <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">
            No se pudo cargar el directorio.
          </h2>
          <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">Revisa tu conexión y vuelve a intentarlo.</p>
          <button className="btn-w mt-2.5" type="button" onClick={reintentar}>
            Reintentar
          </button>
        </section>
      )}

      {estado.fase === 'listo' && resultado.length > 0 && (
        <>
          <section className="cr-grid" aria-label="Directorio de colaboradores" ref={rejilla} key={`p${pagina}`}>
            {visibles.map((c, i) => (
              <TarjetaCredencial
                key={c.id}
                colaborador={c}
                indice={i}
                nuevo={c.id === nuevoId}
                reducido={reducido}
                alAbrir={(x) => setSeleccionado(x.id)}
              />
            ))}
          </section>
          <Paginacion pagina={pagina} total={paginas} resultados={resultado.length} alCambiar={irAPagina} />
        </>
      )}

      {estado.fase === 'listo' && resultado.length === 0 && (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin coincidencias</span>
          <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">
            Ninguna credencial coincide.
          </h2>
          <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">
            Revisa la búsqueda o quita alguno de los filtros. Si la persona aún no existe, puedes registrarla.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            <button className="btn-w" type="button" onClick={limpiarTodo}>
              Limpiar filtros
            </button>
            <button className="btn-w bg-col! text-white!" type="button" onClick={() => setAltaAbierta(true)}>
              + Nuevo colaborador
            </button>
          </div>
        </section>
      )}

      {expediente && <Expediente colaborador={expediente} alCerrar={() => setSeleccionado(null)} />}
      {altaAbierta && <ModalAlta colaboradores={lista} alCerrar={() => setAltaAbierta(false)} alGuardar={alGuardar} />}
      {aviso && <Aviso texto={aviso} />}
    </>
  );
}
