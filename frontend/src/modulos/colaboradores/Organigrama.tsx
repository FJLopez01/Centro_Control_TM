import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown, Search, X } from 'lucide-react';
import { Aviso } from '../../componentes/Aviso';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { useMenosMovimiento, useTemporizadores } from '../../utilidades/movimiento';
import { ORGANIGRAMA, PUESTOS, RAIZ_ORGANIGRAMA, type NodoOrganigrama } from './catalogos';
import { Expediente } from './Expediente';
import { ModalAlta } from './alta/ModalAlta';
import { NodoGerencia, Quien, clasesNodo, hijosVisibles, type ContextoArbol } from './arbol/NodosArbol';
import { PanelOrganigrama } from './arbol/PanelOrganigrama';
import {
  COLOR_DIRECCION_ORGANIGRAMA,
  FILTROS_PLAZA,
  aciertosEn,
  buscarEnOrganigrama,
  direccionDe,
  estadistica,
  ocupantesPorPuesto,
  plazasDe,
  type FiltroPlaza,
} from './reglasOrganigrama';
import type { Colaborador, FormularioAlta } from './tipos';
import { useColaboradores } from './useColaboradores';
import './colaboradores.css';
import './movimiento/flujo.css';
import './organigrama.css';

/** Parámetros de la URL: vista, dirección, búsqueda, tipo de plaza y nodo elegido. */
const PARAM = { vista: 'vista', direccion: 'dir', busqueda: 'q', plaza: 'plaza', nodo: 'nodo' } as const;
type Param = keyof typeof PARAM;

const ARBOL = ORGANIGRAMA;
const DIRECCIONES_ARBOL = ARBOL[RAIZ_ORGANIGRAMA]?.hijos ?? [];
const MODOS = [
  { valor: 'full', etiqueta: 'Organigrama completo' },
  { valor: 'dir', etiqueta: 'Por dirección' },
] as const;
const RAMAS = Object.values(ARBOL).filter((n) => n.tipo !== 'pu');

export function Organigrama() {
  useTituloDocumento('Organigrama · Colaboradores');
  const { estado, reintentar, agregar } = useColaboradores();
  const [params, setParams] = useSearchParams();
  const navegar = useNavigate();
  const reducido = useMenosMovimiento();
  const despues = useTemporizadores();

  const [abiertos, setAbiertos] = useState<Readonly<Record<string, boolean>>>({});
  const [expediente, setExpediente] = useState<string | null>(null);
  const [alta, setAlta] = useState<Partial<FormularioAlta> | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const modoDir = params.get(PARAM.vista) === 'dir';
  const dirParam = params.get(PARAM.direccion) ?? '';
  const direccion = DIRECCIONES_ARBOL.includes(dirParam) ? dirParam : (DIRECCIONES_ARBOL[0] ?? '');
  const busqueda = params.get(PARAM.busqueda) ?? '';
  const plazaParam = params.get(PARAM.plaza) ?? '';
  const filtro: FiltroPlaza = FILTROS_PLAZA.some((f) => f.valor === plazaParam) ? (plazaParam as FiltroPlaza) : '';
  const nodoParam = params.get(PARAM.nodo);
  const seleccionado = nodoParam && ARBOL[nodoParam] ? nodoParam : null;

  const lista = useMemo(() => (estado.fase === 'listo' ? estado.lista : []), [estado]);
  const ocupantes = useMemo(() => ocupantesPorPuesto(lista), [lista]);
  const coincidencias = useMemo(() => buscarEnOrganigrama(ARBOL, busqueda, filtro, ocupantes), [busqueda, filtro, ocupantes]);
  const filtrando = coincidencias !== null;
  const total = useMemo(() => estadistica(ARBOL, RAIZ_ORGANIGRAMA, ocupantes), [ocupantes]);

  function cambiar(cambios: Partial<Record<Param, string>>) {
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(cambios) as [Param, string][]) {
          if (v) n.set(PARAM[k], v);
          else n.delete(PARAM[k]);
        }
        return n;
      },
      { replace: true },
    );
  }

  /** Al elegir un nodo se abren sus ancestros; si está en otra dirección, el selector la sigue. */
  function elegir(id: string | null) {
    if (!id) return cambiar({ nodo: '' });
    const ancestros: Record<string, boolean> = {};
    let p = ARBOL[ARBOL[id]?.padre ?? ''];
    while (p) {
      ancestros[p.id] = true;
      p = ARBOL[p.padre];
    }
    setAbiertos((a) => ({ ...a, ...ancestros }));
    const d = direccionDe(ARBOL, id);
    cambiar({ nodo: seleccionado === id ? '' : id, ...(modoDir && d ? { direccion: d } : {}) });
    // En pantallas angostas el panel queda debajo del árbol: se lleva a la vista.
    if (seleccionado !== id && window.matchMedia?.('(max-width: 1180px)').matches) {
      despues(60, () => document.querySelector('.og-panel')?.scrollIntoView?.({ block: 'start', behavior: reducido ? 'auto' : 'smooth' }));
    }
  }

  const abierto = (n: NodoOrganigrama) => {
    if (filtrando) return true;
    const a = abiertos[n.id];
    if (a !== undefined) return a;
    return n.tipo === 'sub' ? modoDir : true;
  };
  const alternar = (id: string) => {
    const n = ARBOL[id];
    if (n) setAbiertos((a) => ({ ...a, [id]: !abierto(n) }));
  };
  const todas = (v: boolean) => setAbiertos(Object.fromEntries(RAMAS.map((n) => [n.id, v])));

  let orden = 0;
  const contexto: ContextoArbol = {
    arbol: ARBOL,
    ocupantes,
    visibles: coincidencias?.visibles ?? null,
    aciertos: coincidencias?.aciertos ?? null,
    seleccionado,
    resaltado: null,
    abierto,
    alternar,
    elegir,
    retraso: () => (reducido ? '0s' : `${(Math.min(++orden, 30) * 0.018).toFixed(3)}s`),
  };

  const raiz = ARBOL[RAIZ_ORGANIGRAMA]!;
  const dirsVisibles = hijosVisibles(raiz, contexto).filter((d) => !modoDir || d === direccion);
  const nombreDir = ARBOL[direccion]?.corto ?? '';
  const aciertos = coincidencias ? aciertosEn(ARBOL, modoDir ? direccion : RAIZ_ORGANIGRAMA, coincidencias.aciertos) : 0;
  const aciertosTodo = coincidencias ? aciertosEn(ARBOL, RAIZ_ORGANIGRAMA, coincidencias.aciertos) : 0;
  const cuenta = filtrando
    ? `${aciertos} ${aciertos === 1 ? 'coincidencia' : 'coincidencias'}${modoDir ? ` en ${nombreDir}` : ''}`
    : `${total.puestos} puestos · ${total.unidades} unidades · ${total.ocupadas} de ${total.autorizadas} plazas ocupadas`;
  const vacio = estado.fase === 'listo' && dirsVisibles.length === 0;
  const limpiar = () => cambiar({ busqueda: '', plaza: '' });

  function registrar(nodoId: string, codigo: string) {
    const n = ARBOL[nodoId];
    const p = n ? PUESTOS[n.puesto] : undefined;
    if (!p) return;
    setAlta({ coordinacion: 'CGOFP', direccion: p.direccion, puesto: p.clave, plaza: codigo === 'U' ? '' : codigo, denominacion: p.denominacion });
  }
  function alGuardar(c: Colaborador) {
    agregar(c);
    setAlta(null);
    setAviso(`${c.nombre.split(' ')[0]} ${c.apellidoPaterno} ocupa ahora la plaza${c.plaza ? ` ${c.plaza}` : ' única'}`);
    despues(4200, () => setAviso(null));
  }

  const colaboradorExpediente = expediente ? lista.find((c) => c.id === expediente) : undefined;
  const plRaiz = plazasDe(raiz, ocupantes);

  return (
    <>
      <section className="c-fbar og-bar" aria-label="Controles del organigrama">
        <div className="c-frow">
          <div className="og-mode" role="tablist" aria-label="Modo de vista">
            {MODOS.map((m) => {
              const on = (m.valor === 'dir') === modoDir;
              return (
                <button key={m.valor} className={on ? 'on' : ''} type="button" role="tab" aria-selected={on} onClick={() => cambiar({ vista: m.valor === 'dir' ? 'dir' : '', direccion: m.valor === 'dir' ? direccion : '' })}>
                  {m.etiqueta}
                </button>
              );
            })}
          </div>
          <label className="dx-q og-q">
            <Search size={18} strokeWidth={2.2} aria-hidden="true" />
            <input type="search" placeholder="Buscar puesto, gerencia o subgerencia…" aria-label="Buscar puesto o unidad" value={busqueda} onChange={(e) => cambiar({ busqueda: e.target.value })} />
            {busqueda && (
              <button type="button" aria-label="Borrar búsqueda" onClick={() => cambiar({ busqueda: '' })}>
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="og-tools">
            <button className="og-ic" type="button" aria-label="Expandir todas las ramas" title="Expandir todo" onClick={() => todas(true)}>
              <ChevronsUpDown size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <button className="og-ic" type="button" aria-label="Contraer todas las ramas" title="Contraer todo" onClick={() => todas(false)}>
              <ChevronsDownUp size={16} strokeWidth={2.2} aria-hidden="true" />
            </button>
          </div>
        </div>
        {modoDir && (
          <div className="og-dpick" role="tablist" aria-label="Elegir dirección">
            {DIRECCIONES_ARBOL.map((id) => {
              const d = ARBOL[id]!;
              const st = estadistica(ARBOL, id, ocupantes);
              const on = id === direccion;
              return (
                <button key={id} className={`og-dt${on ? ' on' : ''}`} type="button" role="tab" aria-selected={on} onClick={() => cambiar({ direccion: id })} style={{ '--dc': COLOR_DIRECCION_ORGANIGRAMA[id] ?? '#F2B33D' } as CSSProperties}>
                  <span className="og-dt-n disp">{d.numero}</span>
                  <span className="og-dt-t">
                    <b>{d.corto}</b>
                    <small>
                      {st.puestos} puestos · {st.autorizadas - st.ocupadas} vacantes
                    </small>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <div className="c-frow og-meta">
          <div className="c-seg og-ft" role="group" aria-label="Filtrar por tipo de plaza">
            {FILTROS_PLAZA.map((f) => (
              <button key={f.valor || 'todos'} className={filtro === f.valor ? 'on' : ''} type="button" aria-pressed={filtro === f.valor} onClick={() => cambiar({ plaza: f.valor })}>
                {f.etiqueta}
              </button>
            ))}
          </div>
          <span className="dx-count num" aria-live="polite">
            {estado.fase === 'listo' ? cuenta : ''}
          </span>
          <span className="og-legend" aria-hidden="true">
            <span>
              <i className="lg u" />
              Titular único
            </span>
            <span>
              <i className="lg m" />
              Multiplaza
            </span>
            <span>
              <i className="lg a1" />
              Reporta a A1
            </span>
            <span>
              <i className="lg a2" />
              Reporta a A2
            </span>
            <span>
              <i className="lg v" />
              Vacante
            </span>
          </span>
        </div>
      </section>

      {estado.fase === 'cargando' && (
        <section className="og-wrap all" aria-busy="true" aria-label="Cargando organigrama">
          <div className="og-canvas">
            <div className="sk og-sk-root" />
            <div className="og-sk-cols">
              {[0, 1, 2].map((i) => (
                <div key={i} className="og-sk-col">
                  <div className="sk og-sk-h" style={{ animationDelay: `${i * 0.12}s` }} />
                  {[0, 18, 36, 36, 18, 36, 36, 0, 18, 36].map((ml, j) => (
                    <div key={j} className="sk og-sk-r" style={{ marginLeft: ml, animationDelay: `${((i * 10 + j) * 0.04).toFixed(2)}s` }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="sk og-sk-panel" />
        </section>
      )}

      {estado.fase === 'error' && (
        <section className="empty" role="alert">
          <span className="eo" aria-hidden="true" />
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin conexión</span>
          <h2 className="disp m-0 max-w-[640px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">No se pudo cargar la ocupación de plazas.</h2>
          <p className="m-0 max-w-[560px] text-base leading-[1.55] text-white/80">Revisa tu conexión y vuelve a intentarlo.</p>
          <button className="btn-w mt-2.5" type="button" onClick={reintentar}>
            Reintentar
          </button>
        </section>
      )}

      {vacio && (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">
            0
          </span>
          <span className="text-[12.5px] font-extrabold tracking-[.14em] uppercase text-[#B9BBF7]">Sin coincidencias</span>
          <h2 className="disp m-0 max-w-[680px] text-[clamp(34px,4vw,56px)] leading-[.95] font-extrabold tracking-[-.03em]">Ningún puesto coincide.</h2>
          <p className="m-0 max-w-[580px] text-base leading-[1.55] text-white/80">
            {busqueda.trim() ? `No hay puestos ni unidades que coincidan con «${busqueda.trim()}»` : 'No hay puestos con ese tipo de plaza'}
            {modoDir ? ` en ${nombreDir}.` : ' en el organigrama.'} Prueba con otra palabra o quita el filtro de tipo de plaza.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2.5">
            <button className="btn-w" type="button" onClick={limpiar}>
              Limpiar búsqueda y filtros
            </button>
            {modoDir && aciertosTodo > 0 && (
              <button className="btn-w bg-col! text-white!" type="button" onClick={() => cambiar({ vista: '', direccion: '' })}>
                Ver {aciertosTodo} en todo el organigrama
              </button>
            )}
          </div>
        </section>
      )}

      {estado.fase === 'listo' && !vacio && (
        <section className={`og-wrap ${modoDir ? 'iso' : 'all'}`} aria-label="Organigrama de la CGOFP">
          <div className="og-canvas">
            <div className={`og-root ${clasesNodo(raiz, contexto, true)}${modoDir ? ' compact' : ''}`}>
              <button className="og-root-b" type="button" aria-pressed={seleccionado === raiz.id} onClick={() => elegir(raiz.id)}>
                <span className="og-root-k">
                  Titular · <em>Titular único</em>
                </span>
                <span className="og-root-n disp">{PUESTOS[raiz.puesto]?.nombre ?? raiz.nombre}</span>
                <Quien c={plRaiz.por.U} tam="" />
              </button>
              <span className="og-root-st num">
                {total.puestos} puestos · {total.ocupadas}/{total.autorizadas} plazas
              </span>
            </div>

            <div className={`og-dirs ${modoDir ? 'iso' : 'all'}${dirsVisibles.length === 1 ? ' one' : ''}`}>
              {dirsVisibles.map((id, i) => {
                const d = ARBOL[id]!;
                const st = estadistica(ARBOL, id, ocupantes);
                const ab = abierto(d);
                const pct = st.autorizadas ? Math.round((st.ocupadas / st.autorizadas) * 100) : 0;
                const estilo = { '--dc': COLOR_DIRECCION_ORGANIGRAMA[id] ?? '#F2B33D', animationDelay: reducido ? '0s' : `${(i * 0.08).toFixed(2)}s` } as CSSProperties;
                return (
                  <section key={id} className={`og-dir ${clasesNodo(d, contexto, ab)}`} style={estilo} aria-label={d.nombre}>
                    <div className="og-dh">
                      <button className="og-dh-b" type="button" aria-pressed={seleccionado === id} onClick={() => elegir(id)}>
                        <span className="og-dn disp">{d.numero}</span>
                        <span className="og-dh-t">
                          <small>Dirección</small>
                          <b>{d.nombre}</b>
                          <Quien c={plazasDe(d, ocupantes).por.U} />
                        </span>
                      </button>
                      <div className="og-dh-x">
                        <span className="og-dh-st num">
                          {st.puestos} puestos · {st.ocupadas}/{st.autorizadas} plazas
                        </span>
                        <button className="og-chev" type="button" aria-expanded={ab} aria-label={`Mostrar u ocultar ${d.corto}`} onClick={() => alternar(id)}>
                          <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="og-meter" aria-hidden="true">
                        <i style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    <div className={`og-kids${ab ? ' open' : ''}`}>
                      <div className="og-kin">
                        {!d.hijos.length && <p className="og-nil">Sin gerencias todavía.</p>}
                        <div className="og-gers">
                          {hijosVisibles(d, contexto).map((g) => {
                            const ger = ARBOL[g];
                            return ger ? <NodoGerencia key={g} n={ger} num={`${d.numero}.${d.hijos.indexOf(g) + 1}`} x={contexto} /> : null;
                          })}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
          <PanelOrganigrama
            arbol={ARBOL}
            ocupantes={ocupantes}
            seleccionado={seleccionado}
            reducido={reducido}
            alElegir={elegir}
            alAbrirExpediente={(c) => setExpediente(c.id)}
            alRegistrar={registrar}
            alVerDirectorio={(q) => navegar(`/colaboradores/directorio?${new URLSearchParams({ q })}`)}
          />
        </section>
      )}

      {colaboradorExpediente && <Expediente colaborador={colaboradorExpediente} alCerrar={() => setExpediente(null)} />}
      {alta && <ModalAlta colaboradores={lista} inicial={alta} alCerrar={() => setAlta(null)} alGuardar={alGuardar} />}
      {aviso && <Aviso texto={aviso} />}
    </>
  );
}
