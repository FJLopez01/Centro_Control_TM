import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useTituloDocumento } from '../../componentes/TituloDocumento';
import { useMenosMovimiento } from '../../utilidades/movimiento';
import { DENOMINACIONES, DIRECCIONES } from '../colaboradores/catalogos';
import { MenuFiltro } from '../colaboradores/MenuFiltro';
import { hoyIso } from '../colaboradores/reglas';
import { VISTAS, construirEventos, desplazar, indicadores, porDia, ventana, visibles, type Evento, type Filtros, type Vista } from './reglasCalendario';
import { PanelPeriodo } from './calendario/PanelPeriodo';
import { VistaAnio, VistaMes, VistaSemana } from './calendario/VistasCalendario';
import { dia, etiquetaSemestre } from './reglas';
import { usePrograma, type DatosVacaciones } from './usePrograma';
import '../colaboradores/colaboradores.css';
import './vacaciones.css';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** La vista, la fecha y los filtros viven en la URL: sobreviven a recargas y se pueden compartir. */
function leerUrl(p: URLSearchParams, hoy: string) {
  const v = p.get('vista');
  const f = p.get('fecha') ?? '';
  const dir = p.get('dir') ?? '';
  const den = p.get('den') ?? '';
  return {
    vista: (VISTAS.some(([x]) => x === v) ? v : 'mes') as Vista,
    fecha: FECHA.test(f) && !Number.isNaN(dia(f)) ? f : hoy,
    filtros: {
      direccion: DIRECCIONES.some((d) => d.id === dir) ? dir : '',
      denominacion: (DENOMINACIONES as readonly string[]).includes(den) ? den : '',
      pendientes: p.get('pend') !== '0',
    } satisfies Filtros,
  };
}

export function Calendario() {
  useTituloDocumento('Calendario · Vacaciones');
  const { estado, reintentar } = usePrograma();

  if (estado.fase === 'cargando')
    return (
      <div className="vac flex flex-col gap-4" aria-busy="true" aria-label="Cargando calendario">
        <section className="vk">
          {[0, 1, 2, 3].map((i) => <div key={i} className="sk h-[132px] rounded-[28px]" />)}
        </section>
        <section className="cal-sk">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => <div key={i} className="sk" style={{ animationDelay: `${i * 0.08}s` }} />)}
        </section>
      </div>
    );

  if (estado.fase === 'error')
    return (
      <section className="vac empty" role="alert">
        <span className="eo" aria-hidden="true" />
        <span className="e-k">Sin conexión</span>
        <h2 className="disp e-t">No se pudo cargar el programa de vacaciones.</h2>
        <p className="e-p">Revisa tu conexión y vuelve a intentarlo.</p>
        <button className="btn-w" type="button" onClick={reintentar}>
          Reintentar
        </button>
      </section>
    );

  return <CalendarioListo datos={estado} />;
}

function CalendarioListo({ datos }: { datos: DatosVacaciones }) {
  const hoy = hoyIso(new Date());
  const T = dia(hoy);
  const reducido = useMenosMovimiento();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const { vista, fecha, filtros } = leerUrl(params, hoy);
  // Otras secciones abren el calendario con un periodo ya elegido (?periodo=).
  const [seleccion, setSeleccion] = useState(() => params.get('periodo') ?? '');
  const [diaAbierto, setDiaAbierto] = useState('');

  const todos = useMemo(
    () => construirEventos(datos.periodos, datos.programa.solicitudes, datos.personas, datos.inhabiles),
    [datos],
  );
  const kpi = useMemo(() => indicadores(todos, datos.plantilla, datos.periodos, hoy), [todos, datos, hoy]);
  const { a, b, titulo } = ventana(vista, fecha);
  const lista = visibles(todos, a, b, filtros);
  const fuera = porDia(lista, a, b);
  const enVentana = visibles(todos, a, b, { ...filtros, direccion: '', denominacion: '' });
  const personas = new Set(lista.map((e) => e.persona.id)).size;
  const elegido = todos.find((e) => e.id === seleccion);

  function cambiar(c: Record<string, string>) {
    setDiaAbierto('');
    setParams(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(c)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );
  }
  const irA = (v: Vista, f: string) => cambiar({ vista: v === 'mes' ? '' : v, fecha: f === hoy ? '' : f });
  const elegir = (e: Evento) => setSeleccion(e.id);
  const quitarFiltros = () => cambiar({ dir: '', den: '', pend: '' });

  const fueraHoy = kpi.fueraHoy.map((e) => e.persona.nombre);
  const primeraLicencia = kpi.reprogramar[0];
  const tarjetas = [
    {
      cls: 'k1',
      n: kpi.fueraHoy.length,
      l: 'Fuera hoy',
      d: fueraHoy.slice(0, 3).join(', ') + (fueraHoy.length > 3 ? '…' : '') || 'Nadie está de vacaciones hoy',
      ir: () => irA('semana', hoy),
    },
    {
      cls: 'k3',
      n: kpi.conDirector + kpi.porFirmar,
      l: 'Cambios en proceso',
      d: `${kpi.conDirector} con el Director · ${kpi.porFirmar} por firmar`,
      ir: () => navegar('/vacaciones/solicitudes'),
    },
    {
      cls: 'k2',
      n: kpi.reprogramar.length,
      l: 'Reprogramación por licencia',
      d: kpi.reprogramar.length ? 'Periodos que coinciden con licencia médica' : 'Sin choques con licencias',
      ir: () => {
        if (!primeraLicencia) return;
        cambiar({ vista: '', fecha: `${primeraLicencia.inicio.slice(0, 8)}01`, dir: '', den: '' });
        setSeleccion(primeraLicencia.id);
      },
    },
    {
      cls: 'k4',
      n: kpi.porVencer,
      l: 'Días por vencer',
      d: `Sin programar en el ${etiquetaSemestre(kpi.semestreActual)} · no se acumulan`,
      ir: () => navegar('/vacaciones/vacacionista'),
    },
  ];

  const cuenta = (campo: 'direccion' | 'denominacion', v: string) => enVentana.filter((e) => e.persona[campo] === v).length;
  const gente = (dir: string) => new Set(visibles(todos, a, b, { ...filtros, direccion: dir }).map((e) => e.persona.id)).size;
  const chips = [
    filtros.direccion && { l: 'Dirección', v: DIRECCIONES.find((d) => d.id === filtros.direccion)?.corto ?? '', quitar: () => cambiar({ dir: '' }) },
    filtros.denominacion && { l: 'Denominación', v: filtros.denominacion, quitar: () => cambiar({ den: '' }) },
  ].filter((c) => !!c);
  const año = Number(fecha.slice(0, 4)), mes = Number(fecha.slice(5, 7)) - 1;

  return (
    <div className="vac flex flex-col gap-4">
      <section className="vk up d5" aria-label="Resumen">
        {tarjetas.map((k) => (
          <button key={k.l} className={`vk-t ${k.cls}`} type="button" onClick={k.ir}>
            <small>{k.l}</small>
            <b className="disp num">{k.n}</b>
            <span>{k.d}</span>
            <i aria-hidden="true">
              <ArrowUpRight size={16} strokeWidth={2.4} />
            </i>
          </button>
        ))}
      </section>

      <section className="c-fbar cal-bar up d5" aria-label="Controles del calendario">
        <div className="c-frow">
          <div className="c-seg cal-v" role="group" aria-label="Vista de tiempo">
            {VISTAS.map(([v, l]) => (
              <button key={v} className={vista === v ? 'on' : ''} type="button" aria-pressed={vista === v} onClick={() => irA(v, fecha)}>
                {l}
              </button>
            ))}
          </div>
          <div className="cal-nav">
            <button className="cal-ar" type="button" aria-label="Fechas anteriores" onClick={() => irA(vista, desplazar(vista, fecha, -1))}>
              <ChevronLeft size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
            <b className="disp cal-t" aria-live="polite">{titulo}</b>
            <button className="cal-ar" type="button" aria-label="Fechas siguientes" onClick={() => irA(vista, desplazar(vista, fecha, 1))}>
              <ChevronRight size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
            {a <= T && b >= T ? (
              <span className="cal-hoy on">Hoy está aquí</span>
            ) : (
              <button className="cal-hoy" type="button" onClick={() => irA(vista, hoy)}>
                Ir a hoy
              </button>
            )}
          </div>
          <MenuFiltro
            etiqueta="Dirección"
            todas="Todas"
            valor={filtros.direccion}
            total={enVentana.length}
            opciones={DIRECCIONES.map((d) => ({ valor: d.id, etiqueta: `${d.numero} · ${d.corto}`, cantidad: cuenta('direccion', d.id) }))}
            alElegir={(v) => cambiar({ dir: v })}
          />
          <MenuFiltro
            etiqueta="Denominación"
            todas="Todas"
            valor={filtros.denominacion}
            total={enVentana.length}
            opciones={DENOMINACIONES.map((d) => ({ valor: d, etiqueta: d, cantidad: cuenta('denominacion', d) }))}
            alElegir={(v) => cambiar({ den: v })}
          />
          <button className={`tg-b${filtros.pendientes ? ' on' : ''}`} type="button" aria-pressed={filtros.pendientes} onClick={() => cambiar({ pend: filtros.pendientes ? '0' : '' })}>
            <i aria-hidden="true" />
            {filtros.pendientes ? 'Pendientes visibles' : 'Pendientes ocultas'}
          </button>
        </div>
        <div className="c-frow justify-between">
          <div className="lg" role="group" aria-label="Colores por Dirección">
            {DIRECCIONES.map((d) => {
              const on = filtros.direccion === d.id, n = gente(d.id);
              return (
                <button
                  key={d.id}
                  className={`lg-i${on ? ' on' : ''}${filtros.direccion && !on ? ' dim' : ''}${n ? '' : ' zero'}`}
                  type="button"
                  aria-pressed={on}
                  style={{ ['--c' as string]: d.color }}
                  onClick={() => cambiar({ dir: on ? '' : d.id })}
                >
                  <i aria-hidden="true" />
                  <span className="num">{d.numero}</span>
                  {d.corto}
                  <em className="num">{n}</em>
                </button>
              );
            })}
          </div>
          <div className="c-crit" aria-live="polite">
            <span className="dx-count">
              {personas} {personas === 1 ? 'colaborador con vacaciones' : 'colaboradores con vacaciones'} en estas fechas
            </span>
            {chips.map((c) => (
              <span key={c.l} className="chip">
                <small>{c.l}</small>
                {c.v}
                <button type="button" aria-label={`Quitar filtro ${c.l}`} onClick={c.quitar}>
                  <X size={12} strokeWidth={2.6} aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        </div>
      </section>

      {!lista.length && (
        <section className="empty" aria-live="polite">
          <span className="eo" aria-hidden="true" />
          <span className="ew" aria-hidden="true">0</span>
          <span className="e-k">Calendario libre</span>
          <h2 className="disp e-t">{todos.length ? 'Nadie tiene vacaciones en estas fechas' : 'Aún no hay vacaciones programadas'}</h2>
          <p className="e-p">
            {todos.length
              ? 'Prueba con otras fechas, quita los filtros o muestra las solicitudes pendientes.'
              : 'Cuando se carguen los periodos de las tres direcciones aparecerán aquí, coloreados por Dirección.'}
          </p>
          {todos.length ? (
            <button className="btn-w" type="button" onClick={quitarFiltros}>
              Quitar filtros
            </button>
          ) : (
            <button className="btn-w" type="button" onClick={() => navegar('/vacaciones/carga-masiva')}>
              Ir a Carga masiva
            </button>
          )}
        </section>
      )}

      {lista.length > 0 && vista === 'semana' && (
        <VistaSemana eventos={lista} hoy={T} inhabiles={datos.inhabiles} reducido={reducido} a={a} seleccionado={seleccion} alElegir={elegir} fuera={fuera} />
      )}
      {lista.length > 0 && vista === 'mes' && (
        <VistaMes
          eventos={lista}
          hoy={T}
          inhabiles={datos.inhabiles}
          reducido={reducido}
          a={a}
          b={b}
          mes={mes}
          fuera={fuera}
          diaAbierto={diaAbierto}
          alAbrirDia={(f) => setDiaAbierto((x) => (x === f ? '' : f))}
          alElegir={elegir}
          alVerSemana={(f) => irA('semana', f)}
        />
      )}
      {lista.length > 0 && vista === 'anio' && (
        <VistaAnio
          hoy={T}
          inhabiles={datos.inhabiles}
          reducido={reducido}
          año={año}
          mesActual={año === Number(hoy.slice(0, 4)) ? Number(hoy.slice(5, 7)) - 1 : -1}
          fuera={fuera}
          alVerSemana={(f) => irA('semana', f)}
          alVerMes={(f) => irA('mes', f)}
        />
      )}

      {elegido && (
        <PanelPeriodo
          evento={elegido}
          eventos={todos}
          periodos={datos.periodos}
          inhabiles={datos.inhabiles}
          hoy={hoy}
          alCerrar={() => {
            setSeleccion('');
            if (params.has('periodo')) cambiar({ periodo: '' });
          }}
        />
      )}
    </div>
  );
}
