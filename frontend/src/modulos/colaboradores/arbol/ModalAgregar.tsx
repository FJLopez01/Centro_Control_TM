import { useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Capa } from '../../../componentes/Capa';
import { useDialogo } from '../../../componentes/useDialogo';
import { DENOMINACIONES, MAXIMO_PLAZAS, RAIZ_ORGANIGRAMA, nombreTitular, type Estructura, type NodoOrganigrama } from '../catalogos';
import { normalizar } from '../reglas';
import {
  LARGO_CORTO,
  LARGO_NOMBRE,
  NOMBRE_TIPO,
  PADRE,
  erroresCaptura,
  nombreDe,
  type Borrador,
  type CapturaEstructura,
  type TipoAgregable,
} from '../reglasEstructura';

interface Props {
  readonly borrador: Borrador;
  readonly vigente: Estructura;
  readonly captura: CapturaEstructura;
  readonly alCambiar: (cambio: Partial<CapturaEstructura>) => void;
  readonly alCerrar: () => void;
  readonly alEnviar: () => void;
}

const TIPOS: readonly { t: TipoAgregable; nivel: string; descripcion: string }[] = [
  { t: 'dir', nivel: 'N1', descripcion: 'Depende del Coordinador' },
  { t: 'ger', nivel: 'N2', descripcion: 'Dentro de una dirección' },
  { t: 'sub', nivel: 'N3', descripcion: 'Dentro de una gerencia' },
  { t: 'pu', nivel: 'N4', descripcion: 'Dentro de una subgerencia' },
];
const EJEMPLO: Readonly<Record<TipoAgregable, string>> = { dir: 'Dirección de …', ger: 'Gerencia de …', sub: 'Subgerencia de …', pu: 'Enlace Técnico de …' };

/** Alta de una unidad o puesto en el borrador, con vista previa de la cadena jerárquica. */
export function ModalAgregar({ borrador: b, vigente, captura: a, alCambiar, alCerrar, alEnviar }: Props) {
  const dialogo = useRef<HTMLDivElement>(null);
  useDialogo(dialogo, alCerrar);
  const errores = erroresCaptura(b, a);
  const visibles = a.intentado ? errores : {};
  const faltan = Object.keys(errores).length;
  const superior = a.tipo === 'dir' ? null : PADRE[a.tipo];
  const buscado = superior ? (a.como === 'existe' ? superior : superior === 'dir' ? 'raiz' : PADRE[superior as TipoAgregable]) : null;
  const elegido = a.como === 'existe' ? a.padre : a.ancla;
  const mostrarSelector = !!buscado && buscado !== 'raiz';
  const etiquetaSelector = superior ? (a.como === 'existe' ? `${NOMBRE_TIPO[superior]} a la que pertenece` : `La nueva ${NOMBRE_TIPO[superior].toLowerCase()} depende de…`) : '';

  const orden: string[] = [];
  const recorrer = (k: string) => {
    orden.push(k);
    b[k]?.hijos.forEach(recorrer);
  };
  recorrer(RAIZ_ORGANIGRAMA);
  const palabras = normalizar(a.q.trim()).split(/\s+/).filter(Boolean);
  const candidatos = orden
    .map((k) => b[k]!)
    .filter((x) => x.tipo === buscado)
    .filter((x) => palabras.every((w) => normalizar(`${x.nombre} ${x.corto}`).includes(w)));
  const rutaCorta = (id: string) => {
    const r: string[] = [];
    let p = b[b[id]?.padre ?? ''];
    while (p && p.tipo !== 'raiz') {
      r.unshift(p.tipo === 'dir' ? `${p.numero} · ${p.corto || p.nombre}` : p.nombre);
      p = b[p.padre];
    }
    return r.join('  ›  ') || 'Coordinación';
  };

  // Vista previa: ancestros existentes, la unidad superior nueva (si aplica) y el elemento nuevo.
  const cadena: { t: string; l: string; nuevo: boolean; cls: string }[] = [];
  const ancla = a.tipo === 'dir' ? RAIZ_ORGANIGRAMA : elegido;
  if (ancla && b[ancla]) {
    let p: NodoOrganigrama | undefined = b[ancla];
    while (p) {
      cadena.unshift({ t: NOMBRE_TIPO[p.tipo], l: p.tipo === 'raiz' ? nombreDe(p) : p.nombre, nuevo: !vigente[p.id], cls: vigente[p.id] ? '' : 'new' });
      p = b[p.padre];
    }
  } else cadena.push({ t: buscado ? NOMBRE_TIPO[buscado] : '', l: 'Sin elegir', nuevo: false, cls: 'ghost' });
  if (superior && a.como === 'nueva') cadena.push({ t: NOMBRE_TIPO[superior], l: a.nombrePadre.trim() || `Nueva ${NOMBRE_TIPO[superior].toLowerCase()}`, nuevo: true, cls: 'new mk' });
  cadena.push({ t: NOMBRE_TIPO[a.tipo], l: a.nombre.trim() || (a.tipo === 'pu' ? 'Nuevo puesto' : `Nueva ${NOMBRE_TIPO[a.tipo].toLowerCase()}`), nuevo: true, cls: 'new mk me' });

  const error = (clave: keyof typeof visibles) =>
    visibles[clave] ? (
      <span className="og-err" role="alert">
        {visibles[clave]}
      </span>
    ) : null;
  const titularPrevio = a.tipo !== 'pu' && a.nombre.trim() ? nombreTitular({ tipo: a.tipo, nombre: a.nombre.trim() }) : '';

  return (
    <Capa>
      <div className="ov dark" aria-hidden="true" onClick={alCerrar} />
      <div className="md-wrap">
        <div ref={dialogo} className="og-sh" role="dialog" aria-modal="true" aria-labelledby="og-sh-t">
          <div className="og-sh-h">
            <div className="flex flex-col gap-1">
              <span className="og-p-ey am">Administrar estructura · borrador</span>
              <h2 id="og-sh-t" className="disp">
                Agregar a la estructura
              </h2>
            </div>
            <button className="x-btn" type="button" aria-label="Cerrar" onClick={alCerrar}>
              <X size={16} strokeWidth={2.4} aria-hidden="true" />
            </button>
          </div>
          <div className="og-sh-b">
            <div className="og-sh-main">
              <fieldset className="og-fs">
                <legend>
                  <span className="og-fs-n">1</span>¿Qué vas a agregar?
                </legend>
                <div className="og-types">
                  {TIPOS.map((t) => (
                    <button key={t.t} className={`og-ty${a.tipo === t.t ? ' on' : ''}`} type="button" aria-pressed={a.tipo === t.t} onClick={() => alCambiar({ tipo: t.t, q: '' })}>
                      <span className="og-ty-l num">{t.nivel}</span>
                      <b>{NOMBRE_TIPO[t.t]}</b>
                      <small>{t.descripcion}</small>
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="og-fs">
                <legend>
                  <span className="og-fs-n">2</span>¿Dónde se ubica?
                </legend>
                {!superior ? (
                  <p className="og-p-txt m-0">Las direcciones dependen directamente del {nombreDe(b[RAIZ_ORGANIGRAMA]!)}. Se numerará de forma consecutiva.</p>
                ) : (
                  <>
                    <div className="seg og-how" role="group" aria-label="Ubicación">
                      {(
                        [
                          ['existe', 'Alinear con una jerarquía existente'],
                          ['nueva', 'Crear una jerarquía nueva'],
                        ] as const
                      ).map(([v, l]) => (
                        <button key={v} className={a.como === v ? 'on' : ''} type="button" aria-pressed={a.como === v} onClick={() => alCambiar({ como: v, q: '' })}>
                          {l}
                        </button>
                      ))}
                    </div>
                    {a.como === 'nueva' && (
                      <>
                        <label className="og-fld">
                          <span>Nombre de la nueva {NOMBRE_TIPO[superior].toLowerCase()}</span>
                          <input className={`in${visibles.nombrePadre ? ' err' : ''}`} type="text" value={a.nombrePadre} placeholder={EJEMPLO[superior as TipoAgregable]} onChange={(e) => alCambiar({ nombrePadre: e.target.value.slice(0, LARGO_NOMBRE) })} />
                        </label>
                        {error('nombrePadre')}
                        {superior === 'dir' && (
                          <>
                            <label className="og-fld">
                              <span>Nombre corto de la dirección</span>
                              <input className={`in${visibles.cortoPadre ? ' err' : ''}`} type="text" value={a.cortoPadre} placeholder="Ej. Seguridad Operativa" onChange={(e) => alCambiar({ cortoPadre: e.target.value.slice(0, LARGO_CORTO) })} />
                            </label>
                            {error('cortoPadre')}
                          </>
                        )}
                      </>
                    )}
                    {mostrarSelector && (
                      <>
                        <div className={`og-pick${visibles.padre || visibles.ancla ? ' err' : ''}`}>
                          <div className="og-pick-h">
                            <span>{etiquetaSelector}</span>
                            <label className="og-pick-q">
                              <Search size={14} strokeWidth={2.4} aria-hidden="true" />
                              <input type="search" value={a.q} onChange={(e) => alCambiar({ q: e.target.value })} placeholder="Filtrar…" aria-label="Filtrar unidades" />
                            </label>
                          </div>
                          <div className="og-pick-l" role="listbox" aria-label={etiquetaSelector}>
                            {candidatos.map((x) => {
                              const on = elegido === x.id;
                              return (
                                <button
                                  key={x.id}
                                  className={`og-cand${on ? ' on' : ''}${vigente[x.id] ? '' : ' new'}`}
                                  type="button"
                                  role="option"
                                  aria-selected={on}
                                  onClick={() => alCambiar(a.como === 'existe' ? { padre: x.id } : { ancla: x.id })}
                                >
                                  <i aria-hidden="true" />
                                  <span>
                                    <b>{x.tipo === 'dir' ? `${x.numero} · ${x.nombre}` : x.nombre}</b>
                                    <small>{rutaCorta(x.id)}</small>
                                  </span>
                                </button>
                              );
                            })}
                            {!candidatos.length && <p className="og-nil p-3.5">Ninguna unidad coincide con el filtro.</p>}
                          </div>
                        </div>
                        {error('padre')}
                        {error('ancla')}
                      </>
                    )}
                  </>
                )}
              </fieldset>

              <fieldset className="og-fs">
                <legend>
                  <span className="og-fs-n">3</span>
                  {a.tipo === 'pu' ? 'Datos del puesto' : `Datos de la ${NOMBRE_TIPO[a.tipo].toLowerCase()}`}
                </legend>
                <label className="og-fld">
                  <span>{a.tipo === 'pu' ? 'Nombre del puesto' : `Nombre de la ${NOMBRE_TIPO[a.tipo].toLowerCase()}`}</span>
                  <input className={`in${visibles.nombre ? ' err' : ''}`} type="text" value={a.nombre} placeholder={EJEMPLO[a.tipo]} onChange={(e) => alCambiar({ nombre: e.target.value.slice(0, LARGO_NOMBRE) })} data-autofoco />
                </label>
                {error('nombre')}
                {titularPrevio && <span className="hint">Su titular se mostrará como «{titularPrevio}»</span>}
                {a.tipo === 'dir' && (
                  <>
                    <label className="og-fld">
                      <span>Nombre corto</span>
                      <input className={`in${visibles.corto ? ' err' : ''}`} type="text" value={a.corto} placeholder="Ej. Seguridad Operativa" onChange={(e) => alCambiar({ corto: e.target.value.slice(0, LARGO_CORTO) })} />
                    </label>
                    {error('corto')}
                  </>
                )}
                {a.tipo === 'pu' && (
                  <>
                    <div className="og-fld">
                      <span>Tipo de plaza</span>
                      <div className="seg" role="group" aria-label="Tipo de plaza">
                        {(['u', 'm'] as const).map((t) => (
                          <button key={t} className={a.plaza === t ? 'on' : ''} type="button" aria-pressed={a.plaza === t} onClick={() => alCambiar({ plaza: t })}>
                            {t === 'u' ? 'Titular único' : 'Multiplaza'}
                          </button>
                        ))}
                      </div>
                    </div>
                    {a.plaza === 'm' && (
                      <div className="og-step">
                        <button type="button" aria-label="Quitar una plaza" onClick={() => a.plazas > 2 && alCambiar({ plazas: a.plazas - 1 })}>
                          −
                        </button>
                        <b className="disp num" aria-live="polite">
                          {a.plazas}
                        </b>
                        <button type="button" aria-label="Agregar una plaza" onClick={() => a.plazas < MAXIMO_PLAZAS && alCambiar({ plazas: a.plazas + 1 })}>
                          +
                        </button>
                        <span>Plazas A1 … A{a.plazas}</span>
                      </div>
                    )}
                    <div className="og-fld">
                      <span>Denominación sugerida</span>
                      <div className="og-chips" role="group" aria-label="Denominación sugerida">
                        {DENOMINACIONES.map((d) => (
                          <button key={d} className={a.denominacion === d ? 'on' : ''} type="button" aria-pressed={a.denominacion === d} onClick={() => alCambiar({ denominacion: d })}>
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </fieldset>
            </div>

            <aside className="og-sh-pv" aria-label="Vista previa en el árbol">
              <span className="og-p-ey text-[#B9BBF7]">Vista previa en el árbol</span>
              <ol className="og-chain">
                {cadena.map((c, i) => (
                  <li key={i} className={c.cls} style={{ '--i': i, animationDelay: `${(i * 0.05).toFixed(2)}s` } as React.CSSProperties}>
                    <small>{c.t}</small>
                    <b>{c.l}</b>
                    {c.nuevo && <em>Nuevo</em>}
                  </li>
                ))}
              </ol>
              <p>
                {superior && a.como === 'nueva'
                  ? `Se crearán dos elementos: la nueva ${NOMBRE_TIPO[superior].toLowerCase()} y, dentro de ella, ${a.tipo === 'pu' ? 'el puesto' : `la ${NOMBRE_TIPO[a.tipo].toLowerCase()}`}.`
                  : 'Quedará en el borrador hasta que confirmes «Revisar y guardar».'}
              </p>
            </aside>
          </div>
          <div className="og-sh-f">
            <span className={`og-sh-st${faltan ? '' : ' ok'}`}>
              <i aria-hidden="true" />
              {faltan ? `Faltan ${faltan} ${faltan === 1 ? 'dato' : 'datos'}` : 'Listo para agregar'}
            </span>
            <button className="pill-btn ghost lg" type="button" onClick={alCerrar}>
              Cancelar
            </button>
            <button className="pill-btn lg" type="button" onClick={alEnviar}>
              Agregar al borrador
            </button>
          </div>
        </div>
      </div>
    </Capa>
  );
}
