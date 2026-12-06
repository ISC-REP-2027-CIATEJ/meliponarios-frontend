// EJEMPLO_LOCAL_VISITAS_20261201: entrada separada del index.html de producción.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import '../../src/pages/FieldReviews/FieldReviewsPage.css';
import ConsultaVisitaTecnica from '../../src/pages/TechnicalAssignments/ConsultaVisitaTecnica';
import { HistorialMonitoreo } from '../../src/pages/TechnicalAssignments/SeguimientosPanel';
import { crearComplementosVisitaApi } from '../../src/features/technicalAssignments/complementosVisitaApi.mjs';
import { clienteVisitasEjemplo, coordinadorEjemplo, meliponarioEjemplo, filaEjemplo } from '../../tests/fixtures/visitasMonitoreo.mjs';
import './demo.css';

const ejemplo = clienteVisitasEjemplo({ origen: window.location.origin });
const flags = { corta: false };
const api = crearComplementosVisitaApi(ejemplo.cliente, { origenAlmacenamiento: window.location.origin, ahora: () => Date.now() - (flags.corta ? 119000 : 0) });
window.__visitasLocal = { ...ejemplo, api, flags };
function Demo() {
  const [caso, cambiar] = useState('primera');
  const usuario = { id: coordinadorEjemplo, roleId: 3 };
  const numero = caso === 'seguimiento' ? 2 : 1;
  function elegir(valor) {
    ejemplo.estado.sinFotos = valor === 'vacia'; ejemplo.estado.sinMonitoreo = valor === 'vacia';
    ejemplo.estado.falloFotos = valor === 'fallo'; ejemplo.estado.falloMonitoreo = valor === 'fallo';
    cambiar(valor);
  }
  return <main className="demo-visitas">
    <header className="demo-banner"><p className="demo-label">Demostración local</p><h1>Visitas técnicas y monitoreo</h1>
      <p>Datos simulados para revisar el diseño. Este ejemplo no se conecta a Supabase ni guarda información en la base de datos.</p></header>
    <section className="demo-controles"><label>Ejemplo que quieres revisar<select className="review-field" value={caso} onChange={e => elegir(e.target.value)}>
      <option value="primera">Primera visita aprobada</option><option value="seguimiento">Visita de seguimiento</option><option value="historial">Historial de visitas</option>
      <option value="vacia">Visita sin fotografías ni monitoreo</option><option value="fallo">Problema al consultar fotografías y monitoreo</option>
    </select></label></section>
    <section className="km-panel demo-ficha"><h2>Meliponario de ejemplo local</h2>
      {caso === 'historial' ? <HistorialMonitoreo key={caso} registro={{ meliponario_id: meliponarioEjemplo, nombre: 'Meliponario de ejemplo local' }} user={usuario} api={api}/>
        : <ConsultaVisitaTecnica key={caso} fila={filaEjemplo(numero)} user={usuario} api={api}/>}
    </section>
  </main>;
}
createRoot(document.getElementById('root')).render(<Demo/>);
