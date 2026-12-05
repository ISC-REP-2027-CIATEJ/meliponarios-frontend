import EstadoOperativoTag from '../../features/publicMeliponarios/EstadoOperativoTag';
import { useEffect, useId, useMemo, useRef } from 'react';
import { ClientRegistrationButton, OwnerHeader } from '../../components/ClientNavigation';
import { filtrosIniciales } from '../../data/filtros';
import { OfertaTag, PublicFilters, PublicSearch, filtrarVistaPublica, ofertasPublicas } from '../../features/publicMeliponarios/PublicBrowseControls';
import { usePublicMeliponarios } from '../../features/publicMeliponarios/usePublicMeliponarios';
import PublicPhoto from '../../features/publicMeliponarios/PublicPhoto';
import MapCanvas from '../Map/MapCanvas';
import Icon from './Icon';
import CercanosPanel from './CercanosPanel';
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

export default function ExplorePage({ onLogin, onLogout, onOpenMap, onOpenDetail, filtrosBusqueda, onFiltrosChange, user, sessionReady = true }) {
  const publicos = usePublicMeliponarios();
  const tituloResultados = useRef(null);
  const filtrosInicio = useMemo(() => ({ ...filtrosBusqueda, activos: false }), [filtrosBusqueda]);
  const resultados = useMemo(() => filtrarVistaPublica(publicos.items, filtrosInicio), [publicos.items, filtrosInicio]);
  const grupos = useMemo(() => agruparPorMunicipio(resultados), [resultados]);
  const hayFiltros = Object.values(filtrosInicio).some(Boolean);
  const update = cambio => onFiltrosChange(previous => ({ ...previous, ...cambio }));
  const clear = () => onFiltrosChange({ ...filtrosIniciales });
  const irAlMapa = onOpenMap ? () => onOpenMap({ ...filtrosBusqueda }) : undefined;
  const abrir = onOpenDetail ? item => onOpenDetail(item.id) : undefined;
  const nombre = user?.name?.trim().split(/\s+/)[0];
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return <div className="km-with-nav explore-page">
    <a href="#contenido" onClick={event => { event.preventDefault(); document.getElementById('contenido')?.focus(); }} className="km-skip sr-only focus:not-sr-only">Saltar al contenido</a>
    <OwnerHeader user={user} sessionReady={sessionReady} onLogout={onLogout} onLogin={onLogin} onMap={irAlMapa} current="explorar" verde/>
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
            onClick={() => onFiltrosChange(previous => ({ ...previous, oferta: previous.oferta === value ? '' : value }))}>
            <span className="km-icon-tile" data-tone={value}><Icon name={icon} size={25}/></span>
            <span>{value === 'ambos' ? 'Ambos' : label}</span>
          </button>)}
          <a href="#mapa" onClick={irAlMapa ? event => { event.preventDefault(); irAlMapa(); } : undefined}>
            <span className="km-icon-tile"><Icon name="pin" size={25}/></span><span>Mapa</span>
          </a>
        </div>
        <section className="km-home-catalog" aria-labelledby="explore-results">
          <div className="km-heading-row">
            <div className="km-home-results-title"><h2 id="explore-results" ref={tituloResultados} tabIndex={-1} className="km-section-title">{hayFiltros ? 'Resultados' : 'Todos los meliponarios'}</h2>
              {!publicos.loading && !publicos.error && <span className="km-tag" role="status" aria-label={resultados.length + ' meliponarios'}>{formato.format(resultados.length)}</span>}
            </div>
            <button type="button" className="km-button km-button--icon km-button--quiet" aria-label="Actualizar meliponarios" title="Actualizar meliponarios" disabled={publicos.loading} onClick={publicos.recargar}><Icon name="refresh" size={21}/></button>
          </div>
          {publicos.loading && <p role="status" className="km-status">Cargando meliponarios aprobados…</p>}
          {publicos.error && <p role="alert" className="km-status">{publicos.error}</p>}
          {grupos.map(([municipio, items], index) => <GrupoMunicipal key={municipio} municipio={municipio}
            items={items} primero={index === 0} abrir={abrir}/>)}
          {!publicos.loading && !publicos.error && !resultados.length && <div className="km-panel km-empty">
            <span className="km-icon-tile"><Icon name="search" size={24}/></span>
            <h3 className="km-section-title">{hayFiltros ? 'No encontramos meliponarios' : 'Aún no hay meliponarios publicados'}</h3>
            {hayFiltros && <><p>Prueba otro nombre o quita algunos filtros.</p>
              <button type="button" className="km-button km-button--soft" onClick={() => { clear(); tituloResultados.current?.focus(); }}>Ver todos</button>
            </>}
          </div>}
        </section>

        {!publicos.loading && !publicos.error && publicos.items.length > 0 && <Resumen items={publicos.items}/>}
        <div className="km-home-discover">
          <section aria-labelledby="explore-map">
            <div className="km-heading-row">
              <h2 id="explore-map" className="km-section-title">Explora en el mapa</h2>
              <a href="#mapa" className="km-button km-button--quiet" onClick={irAlMapa ? event => { event.preventDefault(); irAlMapa(); } : undefined}>Ver mapa <Icon name="arrow" size={16}/></a>
            </div>
            <div className="km-home-map">
              <MapCanvas puntos={resultados} mostrarPuntos preview/>
            </div>
          </section>
          <CercanosPanel abrir={abrir}/>
        </div>
      </div>
    </main>
  </div>;
}
