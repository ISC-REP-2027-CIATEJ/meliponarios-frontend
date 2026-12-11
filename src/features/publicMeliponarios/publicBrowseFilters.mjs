import { filtrarPublicos } from './publicApi.mjs';

export const ofertasPublicas = [
  { value: 'miel', icon: 'honey', label: 'Miel' },
  { value: 'difusion', icon: 'visit', label: 'Visitas' },
  { value: 'ambos', icon: 'both', label: 'Miel y visitas' },
];

export function filtrarVistaPublica(items, filtros) {
  return filtrarPublicos(items, filtros).filter(item =>
    (!filtros.localidad || item.localidad === filtros.localidad) &&
    (!filtros.oferta || item.ofertaVisualDemo === filtros.oferta),
  );
}
