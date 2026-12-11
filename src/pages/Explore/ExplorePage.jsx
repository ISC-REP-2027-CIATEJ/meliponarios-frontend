import EstadoOperativoTag from '../../features/publicMeliponarios/OperationalStatusTag';
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ClientRegistrationButton, OwnerHeader } from '../../components/ClientNavigation';
import { filtrosIniciales } from '../../data/filters';
import { OfertaTag, PublicFilters, PublicSearch } from '../../features/publicMeliponarios/PublicBrowseControls';
import { filtrarVistaPublica, ofertasPublicas } from '../../features/publicMeliponarios/publicBrowseFilters.mjs';
import { usePublicMeliponarios } from '../../features/publicMeliponarios/usePublicMeliponarios';
import PublicPhoto from '../../features/publicMeliponarios/PublicPhoto';
import ExploreMap from '../Map/MapPage';
import { dentroDelArea, paginasNumeradas, TARJETAS_POR_PAGINA } from './exploreResults.mjs';
import Icon from './Icon';
import CercanosPanel from './NearbyPanel';
import './ExplorePage.css';

const formato = new Intl.NumberFormat('es-MX');

function Resumen({ items }) {
  const datos = [
    ['records', items.length, 'Meliponarios'],
    ['both', new Set(items.map(item => item.municipio).filter(Boolean)).size, 'Municipios'],
    ['honey', items.filter(item => item.vendeMiel).length, 'Venden miel'],
  ];
  return <dl className="km-home-stats" aria-label="Resumen del catálogo público">
    {datos.map(([icon, number, label]) => <div className="km-panel" key={label}>
      <Icon name={icon} size={18}/><dt>{label}</dt><dd>{formato.format(number)}</dd>
    </div>)}
  </dl>;
}

function agruparPorMunicipio(items) {
  const grupos = new Map();
  for (const item of items) {
    const municipio = item.municipio.trim();
    if (!grupos.has(municipio)) grupos.set(municipio, []);
    grupos.get(municipio).push(item);
  }
  return [...grupos].sort(([a], [b]) => Number(!a) - Number(!b) || a.localeCompare(b, 'es-MX'));
}

function TarjetaMeliponario({ item, abrir, prioritaria }) {
  const titulo = useId();
  const lugar = [...new Set([item.localidad.trim(), item.municipio.trim()].filter(Boolean))].join(', ');
  return <a className="km-home-card" href={'#meliponario/' + encodeURIComponent(item.id)} aria-labelledby={titulo}
    onClick={abrir ? event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      abrir(item);
    } : undefined}>
    <div className="km-home-card-photo">
      <PublicPhoto id={item.id} nombre={item.nombre} className="h-full w-full" defer={!prioritaria} priority={prioritaria}/>
    </div>
    <div className="km-home-card-body">
      <h4 id={titulo}>{item.nombre}</h4>
      <p className="km-home-place"><Icon name="pin" size={15}/>{lugar || 'Ubicación sin especificar'}</p>
      <div className="km-home-card-tags">
        {item.ofertaVisualDemo ? <OfertaTag item={item}/> : <span className="km-tag">Sin oferta publicada</span>}
        <EstadoOperativoTag item={item}/>
      </div>
    </div>
  </a>;
}

function GrupoMunicipal({ municipio, items, primero, abrir }) {
  const titulo = useId();
  return <section className="km-home-group" aria-labelledby={titulo}>
    <h3 id={titulo} className="km-section-title">{municipio ? 'Meliponarios en ' + municipio : 'Meliponarios sin municipio registrado'}</h3>
    <ul className="km-home-results">
      {items.map((item, index) => <li key={item.id}>
        <TarjetaMeliponario item={item} abrir={abrir} prioritaria={primero && index === 0}/>
      </li>)}
    </ul>
  </section>;
}

function Paginacion({ pagina, total, cambiar }) {
  if (total < 2) return null;
  const numeros = paginasNumeradas(pagina, total);
  return <nav className="km-explore-pagination" aria-label="Páginas de resultados">
    <button type="button" className="km-button" disabled={pagina === 1} onClick={() => cambiar(pagina - 1)}>Anterior</button>
    {numeros.map((numero, i) => <Fragment key={numero}>
      {i > 0 && numero - numeros[i - 1] > 1 && <span aria-hidden="true">…</span>}
      <button type="button" className={`km-button km-button--icon${numero === pagina ? ' km-button--primary' : ''}`}
        aria-current={numero === pagina ? 'page' : undefined}
        aria-label={'Página ' + numero} onClick={() => { if (numero !== pagina) cambiar(numero); }}>{numero}</button>
    </Fragment>)}
    <button type="button" className="km-button" disabled={pagina === total} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
  </nav>;
}

export default function ExplorePage({ onLogin, onLogout, onOpenMap, onOpenExplore, vistaMapa, onOpenDetail, filtrosBusqueda, onFiltrosChange, user, sessionReady = true }) {
  const publicos = usePublicMeliponarios();
  const tituloResultados = useRef(null);
  const mapa = useRef(null);
  const [area, setArea] = useState(null);
  const [paginaSolicitada, setPagina] = useState(1);
  const [ampliado, setAmpliado] = useState(false);
  const mostrarMapa = vistaMapa || ampliado;

  const actualizarArea = useCallback(nuevaArea => {
    setArea(nuevaArea);
    setPagina(1);
  }, []);
  const filtrosInicio = useMemo(() => ({ ...filtrosBusqueda, activos: false }), [filtrosBusqueda]);
  const filtrados = useMemo(() => filtrarVistaPublica(publicos.items, filtrosInicio), [publicos.items, filtrosInicio]);
  const resultados = useMemo(() => agruparPorMunicipio(filtrados.filter(item => dentroDelArea(item.coordenadas, area)))
    .flatMap(([, items]) => items), [filtrados, area]);
  const totalPaginas = Math.max(1, Math.ceil(resultados.length / TARJETAS_POR_PAGINA));
  const pagina = Math.min(paginaSolicitada, totalPaginas);
  const desde = (pagina - 1) * TARJETAS_POR_PAGINA;
  const grupos = useMemo(() => agruparPorMunicipio(resultados.slice(desde, desde + TARJETAS_POR_PAGINA)), [resultados, desde]);
  const hayFiltros = Object.values(filtrosInicio).some(Boolean);
  function actualizarFiltros(cambiar) {
    onFiltrosChange(cambiar);
    setPagina(1);
  }
  const update = cambio => actualizarFiltros(previous => ({ ...previous, ...cambio }));
  const clear = () => actualizarFiltros({ ...filtrosIniciales });
  const abrir = onOpenDetail ? item => onOpenDetail(item.id) : undefined;
  const nombre = user?.name?.trim().split(/\s+/)[0];
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (vistaMapa) mapa.current?.scrollIntoView({ block: 'nearest' });
  }, [vistaMapa]);

  function cambiarPagina(siguiente) {
    setPagina(siguiente);
    tituloResultados.current?.focus({ preventScroll: true });
    tituloResultados.current?.scrollIntoView({ block: 'start' });
  }

  return <div className="km-with-nav explore-page">
    <a href="#contenido" onClick={event => { event.preventDefault(); document.getElementById('contenido')?.focus(); }} className="km-skip sr-only focus:not-sr-only">Saltar al contenido</a>
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout} onLogin={onLogin} current="explorar" verde/>
    <main id="contenido" tabIndex={-1}>
      <section className="km-home-hero" aria-labelledby="titulo">
        <div className="km-container km-page-heading">
          <div>{nombre && <p className="km-home-greeting">Hola, {nombre}</p>}<h1 id="titulo" className="km-page-title">Descubre los meliponarios de Yucatán</h1></div>
          <ClientRegistrationButton user={user} sessionReady={sessionReady}/>
        </div>
        <div className="km-container">
          <section className="km-home-controls" aria-label="Buscar y filtrar">
            <PublicSearch value={filtrosInicio.busqueda} onChange={busqueda => update({ busqueda })}/>
            <PublicFilters items={publicos.items} filtros={filtrosInicio} update={update} clear={clear} inicio/>
          </section>
        </div>
      </section>

      <div className="km-container km-home-content">
        <div className="km-home-actions" role="group" aria-label="Explorar por actividad">
          {ofertasPublicas.map(({ value, icon, label }) => <button type="button" key={value} aria-pressed={filtrosInicio.oferta === value}
            onClick={() => actualizarFiltros(previous => ({ ...previous, oferta: previous.oferta === value ? '' : value }))}>
            <span className="km-icon-tile" data-tone={value}><Icon name={icon} size={25}/></span>
            <span>{value === 'ambos' ? 'Ambos' : label}</span>
          </button>)}
        </div>
        <div className="km-explore-layout" data-vista={mostrarMapa ? 'mapa' : 'tarjetas'} data-ampliado={ampliado}>
          <div className="km-explore-switch" role="group" aria-label="Vista de exploración">
            <button type="button" className={mostrarMapa ? 'km-button' : 'km-button km-button--primary'} aria-controls="explore-list" aria-pressed={!mostrarMapa}
              onClick={() => { setAmpliado(false); onOpenExplore(); }}>Tarjetas</button>
            <button type="button" className={mostrarMapa ? 'km-button km-button--primary' : 'km-button'} aria-controls="explore-map" aria-pressed={mostrarMapa} onClick={onOpenMap}>Mapa</button>
          </div>
          <section id="explore-list" className="km-home-catalog" aria-labelledby="explore-results">
            <div className="km-heading-row">
              <div className="km-home-results-title"><h2 id="explore-results" ref={tituloResultados} tabIndex={-1} className="km-section-title">Resultados del mapa</h2>
                {!publicos.loading && !publicos.error && area && <span className="km-tag" role="status">{formato.format(resultados.length)} en el área</span>}
              </div>
              <a href="#mapa" className="km-button km-button--quiet km-explore-map-jump" onClick={event => {
                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                mapa.current?.focus();
              }}>Ir al mapa</a>
              <button type="button" className="km-button km-button--icon km-button--quiet" aria-label="Actualizar meliponarios" title="Actualizar meliponarios"
                disabled={publicos.loading} onClick={() => { setPagina(1); publicos.recargar(); }}><Icon name="refresh" size={21}/></button>
            </div>
            {publicos.loading && <p role="status" className="km-status">Cargando meliponarios aprobados…</p>}
            {publicos.error && <p role="alert" className="km-status">{publicos.error}</p>}
            {grupos.map(([municipio, items], index) => <GrupoMunicipal key={municipio} municipio={municipio}
              items={items} primero={index === 0} abrir={abrir}/>)}
            <Paginacion pagina={pagina} total={totalPaginas} cambiar={cambiarPagina}/>
            {!publicos.loading && !publicos.error && area && !resultados.length && <div className="km-panel km-empty">
              <span className="km-icon-tile"><Icon name="search" size={24}/></span>
              <h3 className="km-section-title">{publicos.items.length ? 'No hay coincidencias en el área' : 'Aún no hay meliponarios publicados'}</h3>
              {publicos.items.length > 0 && <p>Aleja el zoom o desplaza el mapa para consultar otra zona.</p>}
              {hayFiltros && <button type="button" className="km-button km-button--soft" onClick={() => { clear(); tituloResultados.current?.focus(); }}>Limpiar filtros</button>}
              {publicos.items.length > 0 && <button type="button" className="km-button km-button--quiet km-explore-empty-map" onClick={onOpenMap}>Ver mapa</button>}
            </div>}
          </section>
          <ExploreMap area={area} puntos={resultados} onViewportChange={actualizarArea} onOpenDetail={onOpenDetail} user={user}
            sessionReady={sessionReady} ampliado={ampliado} onAmpliar={() => setAmpliado(value => !value)} mapaRef={mapa}
            cargando={publicos.loading} error={publicos.error}/>
        </div>
        {!publicos.loading && !publicos.error && publicos.items.length > 0 && <Resumen items={publicos.items}/>}
        <CercanosPanel abrir={abrir}/>
      </div>
    </main>
  </div>;
}
