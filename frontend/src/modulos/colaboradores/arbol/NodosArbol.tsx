import { ChevronDown, Plus } from 'lucide-react';
import type { NodoOrganigrama } from '../catalogos';
import { iniciales } from '../reglas';
import { HIJO, NOMBRE_TIPO } from '../reglasEstructura';
import { plazasDe, tipoPlaza } from '../reglasOrganigrama';
import type { Colaborador } from '../tipos';

/** Contexto compartido por todos los nodos del árbol. */
export interface ContextoArbol {
  readonly arbol: Readonly<Record<string, NodoOrganigrama>>;
  readonly ocupantes: ReadonlyMap<string, readonly Colaborador[]>;
  readonly visibles: ReadonlySet<string> | null;
  readonly aciertos: ReadonlySet<string> | null;
  readonly seleccionado: string | null;
  readonly resaltado: string | null;
  readonly abierto: (n: NodoOrganigrama) => boolean;
  readonly alternar: (id: string) => void;
  readonly elegir: (id: string) => void;
  readonly retraso: () => string;
  /** Solo en modo edición: cambios y errores del borrador, y la acción de agregar dentro de una unidad. */
  readonly edicion: {
    readonly cambios: Readonly<Record<string, 'new' | 'ren' | 'kind'>>;
    readonly errores: Readonly<Record<string, string>>;
    readonly agregar: (padre: string) => void;
  } | null;
}

/** Etiquetas de cambio y error del borrador, y el botón para agregar dentro de la unidad. */
export function Marcas({ n, x, oscuro = false }: { readonly n: NodoOrganigrama; readonly x: ContextoArbol; readonly oscuro?: boolean }) {
  const e = x.edicion;
  if (!e) return null;
  const cambio = e.cambios[n.id];
  const hijo = HIJO[n.tipo];
  const etiqueta = hijo ? `Agregar ${NOMBRE_TIPO[hijo].toLowerCase()} en ${n.tipo === 'raiz' ? 'la Coordinación' : n.nombre}` : '';
  return (
    <>
      {cambio && <span className={`og-tag ${cambio}`}>{cambio === 'new' ? 'Nuevo' : 'Editado'}</span>}
      {e.errores[n.id] && <span className="og-tag err">Revisar</span>}
      {hijo && (
        <button className={`og-add${oscuro ? ' on-dark' : ''}`} type="button" aria-label={etiqueta} title={etiqueta} onClick={() => e.agregar(n.id)}>
          <Plus size={14} strokeWidth={2.8} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

const corto = (c: Colaborador) => `${c.nombre.split(' ')[0]} ${c.apellidoPaterno}`;

export function clasesNodo(n: NodoOrganigrama, x: ContextoArbol, abierto: boolean): string {
  return [
    `og-${n.tipo}`,
    x.seleccionado === n.id ? 'on' : '',
    x.aciertos?.has(n.id) ? 'hit' : '',
    x.aciertos && !x.aciertos.has(n.id) ? 'ctx' : '',
    x.resaltado === n.id ? 'flash' : '',
    abierto ? 'open' : '',
    tipoPlaza(n) === 'u' ? '' : 'multi',
    x.edicion?.cambios[n.id] ? `chg-${x.edicion.cambios[n.id]}` : '',
    x.edicion?.errores[n.id] ? 'err' : '',
    x.edicion ? 'adm' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Ocupante de una plaza (o «Vacante»). */
export function Quien({ c, tam = 'sm', pz }: { readonly c: Colaborador | undefined; readonly tam?: 'sm' | 'xs' | ''; readonly pz?: string }) {
  return (
    <span className={`og-who${tam ? ` ${tam}` : ''}${c ? '' : ' vac'}${pz ? ` q${pz}` : ''}`}>
      {pz && <span className="og-pz">{pz}</span>}
      <span className={`og-av${c ? '' : ' vac'}`}>{c ? iniciales(c) : ''}</span>
      <span>{c ? corto(c) : 'Vacante'}</span>
    </span>
  );
}

function Chevron({ abierto, etiqueta, alAlternar }: { readonly abierto: boolean; readonly etiqueta: string; readonly alAlternar: () => void }) {
  return (
    <button className="og-chev" type="button" aria-expanded={abierto} aria-label={etiqueta} onClick={alAlternar}>
      <ChevronDown size={16} strokeWidth={2.4} aria-hidden="true" />
    </button>
  );
}

const hijosVisibles = (n: NodoOrganigrama, x: ContextoArbol) => n.hijos.filter((h) => !x.visibles || x.visibles.has(h));

/** Puesto de una subgerencia con su tipo de plaza y ocupación. */
function FilaPuesto({ n, x }: { readonly n: NodoOrganigrama; readonly x: ContextoArbol }) {
  const tipo = tipoPlaza(n);
  const pl = plazasDe(n, x.ocupantes);
  const unico = tipo === 'u';
  const puntos = pl.codigos.slice(0, 12);
  return (
    <li>
      <button className={`og-pu ${clasesNodo(n, x, false)}`} type="button" aria-pressed={x.seleccionado === n.id} onClick={() => x.elegir(n.id)} style={{ animationDelay: x.retraso() }}>
        <span className="og-pu-n">{n.nombre}</span>
        <span className="og-pu-m">
          <span className={`og-bdg ${unico ? 'u' : tipo === 'q' ? 'q' : 'm'}`}>{unico ? 'Titular único' : 'Multiplaza'}</span>
          {unico ? (
            <Quien c={pl.por.U} tam="xs" />
          ) : (
            <>
              <span className="og-dots" role="img" aria-label={`${pl.ocupadas} de ${pl.autorizadas} plazas ocupadas`}>
                {puntos.map((k) => {
                  const c = pl.por[k];
                  const rep = c?.reportaA === 'A2' ? 'A2' : 'A1';
                  return <i key={k} className={c ? (tipo === 'q' ? `q${rep}` : 'on') : ''} title={`${k} · ${c ? corto(c) + (tipo === 'q' ? ` · reporta a ${rep}` : '') : 'vacante'}`} />;
                })}
                {pl.autorizadas > 12 && <em>+{pl.autorizadas - 12}</em>}
              </span>
              <span className="og-oc num">
                {pl.ocupadas}/{pl.autorizadas}
              </span>
            </>
          )}
          <Marcas n={n} x={x} />
        </span>
      </button>
    </li>
  );
}

/** Subgerencia: titular (o titulares A1 y A2) y sus puestos. */
function NodoSub({ n, num, x }: { readonly n: NodoOrganigrama; readonly num: string; readonly x: ContextoArbol }) {
  const abierto = x.abierto(n);
  const pl = plazasDe(n, x.ocupantes);
  const dos = tipoPlaza(n) === 't';
  return (
    <div className={`og-sub ${clasesNodo(n, x, abierto)}`} style={{ animationDelay: x.retraso() }}>
      <div className="og-nh">
        <Chevron abierto={abierto} etiqueta="Mostrar u ocultar puestos" alAlternar={() => x.alternar(n.id)} />
        <button className="og-nb" type="button" aria-pressed={x.seleccionado === n.id} onClick={() => x.elegir(n.id)}>
          <span className="og-num num">{num}</span>
          <span className="og-nt">
            <small>
              Subgerencia · {n.hijos.length} {n.hijos.length === 1 ? 'puesto' : 'puestos'}
            </small>
            <b>{n.nombre}</b>
            {dos ? (
              <span className="og-two">
                <Quien c={pl.por.A1} pz="A1" />
                <Quien c={pl.por.A2} pz="A2" />
              </span>
            ) : (
              <Quien c={pl.por.U} />
            )}
          </span>
        </button>
        {x.edicion && (
          <span className="og-nx">
            <Marcas n={n} x={x} />
          </span>
        )}
      </div>
      <div className={`og-kids${abierto ? ' open' : ''}`}>
        <div className="og-kin">
          {!n.hijos.length && <p className="og-nil">Sin puestos todavía.</p>}
          <ul className="og-pus">
            {hijosVisibles(n, x).map((h) => {
              const p = x.arbol[h];
              return p ? <FilaPuesto key={h} n={p} x={x} /> : null;
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Gerencia con su titular y subgerencias. */
export function NodoGerencia({ n, num, x }: { readonly n: NodoOrganigrama; readonly num: string; readonly x: ContextoArbol }) {
  const abierto = x.abierto(n);
  const pl = plazasDe(n, x.ocupantes);
  return (
    <div className={`og-ger ${clasesNodo(n, x, abierto)}`} style={{ animationDelay: x.retraso() }}>
      <div className="og-nh">
        <Chevron abierto={abierto} etiqueta="Mostrar u ocultar subgerencias" alAlternar={() => x.alternar(n.id)} />
        <button className="og-nb" type="button" aria-pressed={x.seleccionado === n.id} onClick={() => x.elegir(n.id)}>
          <span className="og-num num">{num}</span>
          <span className="og-nt">
            <small>
              Gerencia · {n.hijos.length} {n.hijos.length === 1 ? 'subgerencia' : 'subgerencias'}
            </small>
            <b>{n.nombre}</b>
            <Quien c={pl.por.U} />
          </span>
        </button>
        {x.edicion && (
          <span className="og-nx">
            <Marcas n={n} x={x} />
          </span>
        )}
      </div>
      <div className={`og-kids${abierto ? ' open' : ''}`}>
        <div className="og-kin">
          {!n.hijos.length && <p className="og-nil">Sin subgerencias todavía.</p>}
          <div className="og-subs">
            {hijosVisibles(n, x).map((h) => {
              const s = x.arbol[h];
              return s ? <NodoSub key={h} n={s} num={`${num}.${n.hijos.indexOf(h) + 1}`} x={x} /> : null;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export { hijosVisibles };
