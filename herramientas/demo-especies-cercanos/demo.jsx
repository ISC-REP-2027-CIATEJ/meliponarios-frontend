import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import AdminSpeciesPage from '../../src/pages/AdminSpecies/AdminSpeciesPage';
import CercanosPanel from '../../src/pages/Explore/CercanosPanel';
import { crearCatalogoEspecies } from '../../src/features/adminSpecies/especiesApi.mjs';
import { crearApiCercanos } from '../../src/features/publicMeliponarios/cercanosApi.mjs';
import { adminLocal, crearEntornoLocal } from '../../tests/fixtures/especiesCercanos.mjs';
import '../../src/index.css';
import './demo.css';

const entorno = crearEntornoLocal(), catalogo = crearCatalogoEspecies(entorno.cliente), cercanos = crearApiCercanos(entorno.cliente);
const cuenta = { id: adminLocal, roleId: 1, name: 'Administración de ejemplo local', roleName: 'Administrador general', mfaRequired: false };
// Solo esta entrada independiente expone los ejemplos para comprobarlos en el navegador local.
window.__kaabmapEjemploLocal = entorno;
function Demo() {
  const [tab, cambiar] = useState('especies'), [ficha, abrir] = useState(null);
  return <><aside className="demo-local-bar" aria-label="Demostración local">
    <div><strong>Demostración local de KaabMap</strong><p>Datos ficticios y ubicación simulada. Las operaciones solo cambian esta sesión de ejemplo.</p></div>
    <nav aria-label="Bloques del ejemplo"><button className="km-button" type="button" aria-pressed={tab === 'especies'} onClick={() => cambiar('especies')}>Especies</button>
      <button className="km-button" type="button" aria-pressed={tab === 'cercanos'} onClick={() => cambiar('cercanos')}>Cerca de ti</button></nav>
  </aside>
    {tab === 'especies' ? <AdminSpeciesPage user={cuenta} sessionReady api={catalogo} onLogout={async () => {}}/>
      : <main className="demo-nearby"><CercanosPanel consultar={(entrada, opciones) => cercanos.buscar(entrada, opciones)}
        pedirUbicacion={async () => ({ latitud: 20.97543, longitud: -89.61234 })} abrir={row => abrir(row)}/>
        {ficha && <div className="km-panel km-inset"><h2 className="km-section-title">{ficha.nombre}</h2><p>La ficha seleccionada corresponde a este registro ficticio local.</p>
          <button className="km-button" type="button" onClick={() => abrir(null)}>Cerrar ejemplo de ficha</button></div>}
      </main>}
  </>;
}
createRoot(document.getElementById('root')).render(<StrictMode><Demo/></StrictMode>);
