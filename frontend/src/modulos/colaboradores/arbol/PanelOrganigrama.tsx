import { ChevronRight, X } from 'lucide-react';
import { COLOR_DENOMINACION, PUESTOS, RAIZ_ORGANIGRAMA } from '../catalogos';
import { iniciales, nombreCompleto } from '../reglas';
import {
  TIPO_NODO,
  contenidoDe,
  estadistica,
  plazasDe,
  rutaDe,
  tipoPlaza,
  titularDe,
  vinculacion,
  type Arbol,
} from '../reglasOrganigrama';
import type { Colaborador } from '../tipos';

interface Props {
  readonly arbol: Arbol;
  readonly ocupantes: ReadonlyMap<string, readonly Colaborador[]>;
  readonly seleccionado: string | null;
  readonly reducido: boolean;
  readonly alElegir: (id: string | null) => void;
  readonly alAbrirExpediente: (c: Colaborador) => void;
  readonly alRegistrar: (nodoId: string, codigo: string) => void;
  readonly alVerDirectorio: (busqueda: string) => void;
}

const corto = (c: Colaborador) => `${c.nombre.split(' ')[0]} ${c.apellidoPaterno}`;
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Panel lateral: resumen de la estructura o detalle de la unidad/puesto seleccionado. */
export function PanelOrganigrama(props: Props) {
  return (
    <aside className="og-panel" aria-live="polite" aria-label="Detalle del organigrama">
      {props.seleccionado && props.arbol[props.seleccionado] ? <Detalle {...props} id={props.seleccionado} /> : <Resumen {...props} />}
    </aside>
  );
}

function Resumen({ arbol, ocupantes }: Props) {
  const tot = estadistica(arbol, RAIZ_ORGANIGRAMA, ocupantes);
  const cuenta = (t: string) => Object.values(arbol).filter((n) => n.tipo === t).length;
  const pct = tot.autorizadas ? Math.round((tot.ocupadas / tot.autorizadas) * 100) : 0;
  const cifras = [
    { n: cuenta('dir'), l: 'Direcciones' },
    { n: cuenta('ger'), l: 'Gerencias' },
    { n: cuenta('sub'), l: 'Subgerencias' },
    { n: tot.puestos, l: 'Puestos' },
  ];
  return (
    <div className="og-pin">
      <span className="og-p-ey">Estructura vigente</span>
      <h3 className="disp og-p-n">CGOFP en un vistazo</h3>
      <div className="og-ov">
        {cifras.map((v) => (
          <div key={v.l}>
            <b className="disp num">{v.n}</b>
            <span>{v.l}</span>
          </div>
        ))}
      </div>
      <div className="og-ring-w">
        <div className="og-ring" style={{ '--p': pct } as React.CSSProperties} role="img" aria-label={`${pct} por ciento de plazas ocupadas`}>
          <b className="disp num">{pct}%</b>
          <small>ocupación</small>
        </div>
        <dl className="og-ring-l">
          <div>
            <dt>Autorizadas</dt>
            <dd className="num">{tot.autorizadas}</dd>
          </div>
          <div>
            <dt>Ocupadas</dt>
            <dd className="num">{tot.ocupadas}</dd>
          </div>
          <div>
            <dt>Vacantes</dt>
            <dd className="num">{tot.autorizadas - tot.ocupadas}</dd>
          </div>
        </dl>
      </div>
      <div className="og-p-sec">
        <h4>Tipos de plaza</h4>
        <ul className="og-kinds">
          <li>
            <span className="og-bdg u">Titular único</span>
            <span>Una sola persona ocupa el puesto.</span>
          </li>
          <li>
            <span className="og-bdg m">Multiplaza</span>
            <span>Plazas A1, A2… para varias personas en el mismo puesto.</span>
          </li>
          <li>
            <span className="og-bdg q">Multiplaza vinculada</span>
            <span>Cada maquinista reporta al Subgerente A1 o al A2.</span>
          </li>
        </ul>
      </div>
      <p className="og-tip">Haz clic en cualquier unidad o puesto para ver quién lo ocupa y abrir su expediente.</p>
    </div>
  );
}

function Detalle({ arbol, ocupantes, id, reducido, alElegir, alAbrirExpediente, alRegistrar, alVerDirectorio }: Props & { readonly id: string }) {
  const n = arbol[id]!;
  const tipo = tipoPlaza(n);
  const pl = plazasDe(n, ocupantes);
  const esUnidad = n.tipo !== 'pu' && n.tipo !== 'raiz';
  const puesto = PUESTOS[n.puesto];
  const den = puesto?.denominacion;
  const [fondo, texto] = den ? COLOR_DENOMINACION[den] : ['#17161A', '#fff'];
  const ruta = rutaDe(arbol, id);
  const vinculo = vinculacion(arbol, id, ocupantes);
  const st = estadistica(arbol, id, ocupantes);
  const tituloPlazas = tipo === 'u' ? (n.tipo === 'pu' ? 'Ocupante' : 'Titular de la unidad') : tipo === 't' ? 'Titulares A1 y A2' : `Plazas A1 … A${pl.autorizadas}`;
  const etiquetaTipo = tipo === 'u' ? 'Titular único' : tipo === 't' ? 'Dos titulares · A1 y A2' : tipo === 'q' ? 'Multiplaza vinculada' : 'Multiplaza';
  const contenido = contenidoDe(arbol, id);
  const animar = reducido ? undefined : { animation: 'cPop .4s cubic-bezier(.16,1,.3,1) both' };

  return (
    <div className="og-pin" style={animar} key={id}>
      <div className="og-p-h">
        <span className="og-p-ey">{n.tipo === 'raiz' ? 'Titular de la Coordinación' : `${TIPO_NODO[n.tipo]}${n.tipo === 'pu' ? '' : ' · unidad'}`}</span>
        <button className="x-btn og-x" type="button" aria-label="Cerrar detalle" onClick={() => alElegir(null)}>
          <X size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>
      {ruta.length > 0 && (
        <ol className="og-crumb" aria-label="Ruta jerárquica">
          {ruta.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => alElegir(p.id)}>
                {p.tipo === 'raiz' ? 'Coordinación' : p.tipo === 'dir' ? p.corto : p.nombre}
              </button>
            </li>
          ))}
        </ol>
      )}
      <h3 className="disp og-p-n">{n.tipo === 'raiz' ? titularDe(n) : n.nombre}</h3>
      {esUnidad && (
        <span className="og-p-tit">
          Titular: <b>{titularDe(n)}</b>
        </span>
      )}
      <div className="og-p-bd">
        <span className={`og-bdg lg ${tipo === 'u' ? 'u' : tipo === 'q' ? 'q' : 'm'}`}>{etiquetaTipo}</span>
        {n.tipo === 'pu' && den && (
          <span className="cr-den" style={{ background: fondo, color: texto }}>
            {den}
          </span>
        )}
      </div>
      <div className="og-p-st">
        <div>
          <b className="disp num">{pl.autorizadas}</b>
          <span>Autorizadas</span>
        </div>
        <div>
          <b className="disp num">{pl.ocupadas}</b>
          <span>Ocupadas</span>
        </div>
        <div className="vac">
          <b className="disp num">{pl.autorizadas - pl.ocupadas}</b>
          <span>Vacantes</span>
        </div>
      </div>
      <div className="og-p-sec">
        <h4>{tituloPlazas}</h4>
        <div className={`og-slots${tipo === 'u' ? ' one' : ''}`}>
          {pl.codigos.map((codigo, i) => {
            const c = pl.por[codigo];
            const rep = c?.reportaA === 'A2' ? 'A2' : 'A1';
            return (
              <button
                key={codigo}
                className={`og-slot ${c ? 'occ' : 'vac'}${tipo === 'q' && c ? ` q${rep}` : ''}`}
                type="button"
                aria-label={c ? `Ver expediente de ${nombreCompleto(c)}` : `Registrar colaborador en la plaza ${codigo === 'U' ? 'única' : codigo}`}
                onClick={() => (c ? alAbrirExpediente(c) : alRegistrar(id, codigo))}
                style={{ animationDelay: `${(Math.min(i, 16) * 0.03).toFixed(2)}s` }}
              >
                <span className="og-slot-c num">{codigo === 'U' ? 'Única' : codigo}</span>
                <span className={`og-av${c ? '' : ' vac'}`}>{c ? iniciales(c) : ''}</span>
                <span className="og-slot-t">
                  <b>{c ? nombreCompleto(c) : 'Plaza vacante'}</b>
                  <small>{c ? `N.º ${c.numero} · ${c.sede}${c.estatus === 'com' || c.comision ? ' · Comisionado' : ''}` : 'Registrar colaborador en esta plaza'}</small>
                  {tipo === 'q' && c && <em>Reporta a {rep}</em>}
                </span>
                <span className="og-slot-go" aria-hidden="true">
                  <ChevronRight size={16} strokeWidth={2.4} />
                </span>
              </button>
            );
          })}
        </div>
      </div>
      {vinculo && (
        <div className="og-p-sec">
          <h4>Vinculación con Subgerentes</h4>
          <div className="og-split" aria-hidden="true">
            {vinculo.map((v) => (
              <i key={v.codigo} className={`q${v.codigo}`} style={{ flex: v.maquinistas.length || 0.001 }} />
            ))}
          </div>
          <span className="og-split-l num">{vinculo.map((v) => `${v.maquinistas.length} reportan a ${v.codigo}`).join(' · ')}</span>
          {vinculo.map((v) => (
            <div key={v.codigo} className={`og-link q${v.codigo}`}>
              <div className="og-link-h">
                <span className="og-pz">{v.codigo}</span>
                <span className={`og-av${v.subgerente ? '' : ' vac'}`}>{v.subgerente ? iniciales(v.subgerente) : ''}</span>
                <span>
                  <b>
                    Subgerente {v.codigo} · {v.subgerente ? corto(v.subgerente) : 'vacante'}
                  </b>
                  <small>{plural(v.maquinistas.length, 'maquinista vinculado', 'maquinistas vinculados')}</small>
                </span>
              </div>
              {v.maquinistas.length ? (
                <ul>
                  {v.maquinistas.map((m) => (
                    <li key={m.id}>
                      <button type="button" onClick={() => alAbrirExpediente(m)}>
                        <span>{corto(m)}</span>
                        <small className="num">
                          {m.plaza} · {m.sede}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="og-nil">Sin maquinistas vinculados.</p>
              )}
            </div>
          ))}
        </div>
      )}
      {n.tipo !== 'pu' && (
        <div className="og-p-sec">
          <h4>Rama</h4>
          <p className="og-p-txt">
            {contenido ? `${contenido} · ${st.ocupadas} de ${st.autorizadas} plazas ocupadas en la rama` : 'Todavía no tiene unidades ni puestos dependientes.'}
          </p>
        </div>
      )}
      <div className="og-p-act">
        <button className="pill-btn ghost" type="button" onClick={() => alVerDirectorio(titularDe(n))}>
          Ver ocupantes en Directorio
        </button>
      </div>
    </div>
  );
}
