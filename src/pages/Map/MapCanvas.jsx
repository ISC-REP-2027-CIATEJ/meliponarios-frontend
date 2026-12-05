import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { limitesPeninsula } from '../../data/ubicacionesDemo';
import { mismaArea } from '../Explore/exploreResults.mjs';
import { mapConfig } from './mapConfig';
import './MapPage.css';

// Los nombres de los registros se renderizan como texto.
const abeja = '<svg viewBox="0 0 24 24" width="25" height="25" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><ellipse cx="12" cy="14" rx="4" ry="7"/><path d="M8 12h8M8 16h8M10 7 8 3m6 4 2-4M8 10C0 1 0 15 8 14m8-4c8-9 8 5 0 4"/></svg>';
const clasesOferta = { miel: 'kaab-miel', difusion: 'kaab-difusion', ambos: 'kaab-ambos' };

function gruposVisibles(map, puntos) {
  const grupos = [];
  const zoom = map.getZoom();
  const radio = zoom < 10 ? 65 : 37;
  const centro = map.getCenter().lng;
  for (const punto of puntos) {
    const [lat, lng] = punto.coordenadas;
    const coordenadas = [lat, lng + Math.round((centro - lng) / 360) * 360];
    const pixel = map.project(coordenadas, zoom);
    const grupo = grupos.find(g => g.pixel.distanceTo(pixel) < radio);
    if (grupo) grupo.items.push({ punto, coordenadas });
    else grupos.push({ pixel, items: [{ punto, coordenadas }] });
  }
  return grupos;
}

function nombreMarcador(punto) {
  return punto.privadoDemo ? 'Solo tú: ' + punto.nombre + ' · ' + punto.etiquetaPrivada : punto.nombre;
}

function opcionesGrupo(items, elegir) {
  const lista = document.createElement('ul');
  lista.className = 'kaab-marker-options';
  for (const { punto } of items) {
    const opcion = document.createElement('li');
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'km-button km-button--quiet';
    boton.textContent = nombreMarcador(punto);
    boton.addEventListener('click', () => elegir(punto));
    opcion.append(boton);
    lista.append(opcion);
  }
  return lista;
}

export default function MapCanvas({ ref, puntos, puntosPropios, onSelect, onViewportChange, ubicacion }) {
  const contenedor = useRef(null);
  const mapa = useRef(null);
  const capasMarcadores = useRef(null);
  const ubicacionCapa = useRef(null);
  const elegir = useRef(onSelect);
  const [estado, setEstado] = useState('cargando');
  const [intento, setIntento] = useState(0);
  useEffect(() => { elegir.current = onSelect; }, [onSelect]);

  useEffect(() => {
    const elemento = contenedor.current;
    const map = L.map(elemento, { zoomControl: false, zoomAnimation: false, minZoom: 3, maxZoom: 19, scrollWheelZoom: false });
    mapa.current = map;
    map.fitBounds(limitesPeninsula, { padding: [18, 18] });
    L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    capasMarcadores.current = [L.layerGroup().addTo(map), L.layerGroup().addTo(map)];
    ubicacionCapa.current = L.layerGroup().addTo(map);

    let anterior = null;
    function publicarArea() {
      const bounds = map.getBounds();
      const area = { sur: bounds.getSouth(), norte: bounds.getNorth(), oeste: bounds.getWest(), este: bounds.getEast(), zoom: map.getZoom() };
      if (mismaArea(anterior, area)) return;
      anterior = area;
      onViewportChange(area);
    }
    const resize = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      publicarArea();
    });
    resize.observe(elemento);
    map.on('moveend', publicarArea);
    publicarArea();
    return () => {
      resize.disconnect();
      map.off('moveend', publicarArea);
      map.remove();
      mapa.current = null;
    };
  }, [onViewportChange]);

  useEffect(() => {
    const map = mapa.current;
    let cargadas = 0;
    const tiles = L.tileLayer(mapConfig.url, { attribution: mapConfig.attribution, maxZoom: mapConfig.maxZoom });
    tiles.on('tileload', () => { cargadas++; setEstado('listo'); });
    tiles.on('tileerror', () => { if (!cargadas) setEstado('error'); });
    tiles.addTo(map);
    const timeout = setTimeout(() => { if (!cargadas) setEstado('error'); }, 12000);
    return () => { clearTimeout(timeout); tiles.off(); if (map.hasLayer(tiles)) map.removeLayer(tiles); };
  }, [intento]);

  useEffect(() => {
    const map = mapa.current;
    const [publica, privada] = capasMarcadores.current;
    for (const [capa, puntosDeLaCapa] of [[publica, puntos], [privada, puntosPropios]]) {
      for (const { items } of gruposVisibles(map, puntosDeLaCapa)) {
        const { punto, coordenadas } = items[0];
        const agrupado = items.length > 1;
        const limites = agrupado ? L.latLngBounds(items.map(item => item.coordenadas)) : null;
        const nombre = agrupado ? (punto.privadoDemo ? 'Solo tú: ' : '') + 'Grupo de ' + items.length + ' meliponarios' : nombreMarcador(punto);
        const icon = L.divIcon({
          className: ['kaab-marker', punto.privadoDemo && 'kaab-privado', agrupado ? 'kaab-cluster' : clasesOferta[punto.ofertaVisualDemo] || 'kaab-sin-clasificar'].filter(Boolean).join(' '),
          html: '<span class="kaab-pin">' + abeja + (agrupado ? '<b>' + items.length + '</b>' : '') + '</span>',
          iconSize: [46, 52], iconAnchor: [23, 48],
        });
        const marker = L.marker(limites?.getCenter() ?? coordenadas, {
          icon, title: nombre, alt: nombre, autoPanOnFocus: false, zIndexOffset: punto.privadoDemo ? 500 : 0,
        }).addTo(capa);
        const element = marker.getElement();
        element.setAttribute('aria-label', nombre);
        element.addEventListener('keydown', event => {
          if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            element.click();
          }
        });
        if (!agrupado) marker.on('click', () => elegir.current(punto));
        else if (map.getZoom() < 10) marker.on('click', () => {
          if (document.activeElement === element) map.getContainer().focus({ preventScroll: true });
          const zoom = Math.max(map.getZoom() + 1, Math.min(11, map.getBoundsZoom(limites, false, [90, 90])));
          map.setView(limites.getCenter(), zoom, { animate: false });
        });
        else {
          marker.bindPopup(() => opcionesGrupo(items, puntoElegido => elegir.current(puntoElegido)), { autoPan: false, maxHeight: 180 });
          marker.on('popupopen', event => event.popup.getElement()?.querySelector('button')?.focus({ preventScroll: true }));
          marker.on('popupclose', event => {
            const activo = document.activeElement;
            if (element.isConnected && (activo === document.body || event.popup.getElement()?.contains(activo))) {
              element.focus({ preventScroll: true });
            }
          });
        }
      }
    }
    return () => { publica.clearLayers(); privada.clearLayers(); };
  }, [puntos, puntosPropios]);

  useEffect(() => {
    const grupo = ubicacionCapa.current;
    grupo.clearLayers();
    if (!ubicacion) return;
    L.circle(ubicacion.coordenadas, { radius: ubicacion.precision, color: '#2563eb', weight: 1, fillOpacity: 0.10 }).addTo(grupo);
    L.circleMarker(ubicacion.coordenadas, { radius: 8, color: 'white', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).addTo(grupo).bindTooltip('Tu ubicación aproximada');
  }, [ubicacion]);

  useImperativeHandle(ref, () => ({
    peninsula: () => mapa.current?.fitBounds(limitesPeninsula, { padding: [18, 18], animate: false }),
    localizar: coordenadas => mapa.current?.setView(coordenadas, 11, { animate: false }),
  }), []);

  return <div className="kaab-map-frame" onKeyDown={event => {
    if (event.key === 'Escape' && event.currentTarget.querySelector('.leaflet-popup')) {
      event.stopPropagation();
      mapa.current?.closePopup();
    }
  }}>
    <div ref={contenedor} className="kaab-map" role="region" aria-label="Mapa interactivo de los meliponarios"/>
    {estado !== 'listo' && <div className="kaab-map-status" role="status">
      {estado === 'cargando' ? 'Cargando el mapa…' : <>El mapa base no está disponible.<button type="button" className="km-button km-button--soft" onClick={() => { setEstado('cargando'); setIntento(n => n + 1); }}>Reintentar mapa</button></>}
    </div>}
  </div>;
}
