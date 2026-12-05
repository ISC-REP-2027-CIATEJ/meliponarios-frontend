import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizarExportacionAuditoria } from '../src/features/audit/auditModel.mjs';
import { criteriosAuditoria, detalleAuditoria, filaAuditoria, textoReporte } from '../src/features/audit/auditReportModel.mjs';
import { crearArchivoAuditoria, hojasAuditoria, nombreArchivoAuditoria } from '../src/features/audit/exportarAuditoria.mjs';
import { actorAuditoria, eventoAuditoria, exportacionAuditoria, filtrosAuditoria, personaAuditoria } from './fixtures/auditoria.mjs';

const fuenteBase64 = (await readFile(new URL('../src/features/research/assets/DejaVuSans.ttf', import.meta.url))).toString('base64');
const reporteEjemplo = cambios => normalizarExportacionAuditoria(exportacionAuditoria(cambios), filtrosAuditoria, 'pdf');

test('los UUID no aparecen en filas, comparaciones ni criterios; se conservan nombres y valores enmascarados', () => {
  const evento = eventoAuditoria({ origen: 'authenticated', descripcion: 'Actualizó los datos de ' + actorAuditoria,
    cambios_legibles: [
      { campo: 'id', etiqueta: 'Identificador', anterior: actorAuditoria, nuevo: personaAuditoria },
      { campo: 'telefono', etiqueta: 'Teléfono', anterior: '******1234', nuevo: '******9876' },
      { campo: 'foto_perfil_storage', etiqueta: 'Archivo', anterior: 'perfiles/a.jpg', nuevo: 'perfiles/b.jpg' },
    ] });
  const reporte = reporteEjemplo({ eventos: [evento] });
  const filas = filaAuditoria(reporte.eventos[0]);
  assert.equal(filas.length, 6);
  assert.equal(filas[4], 'Usuario autenticado');
  assert(filas[5].includes('******1234 → ******9876'));
  assert(!filas.join(' ').includes('perfiles/'));
  assert(!filas.join(' ').includes(actorAuditoria));
  const criterios = criteriosAuditoria({ ...reporte, consulta: { ...reporte.consulta, actorId: personaAuditoria }, responsableFiltro: 'Persona elegida' });
  assert(criterios.some(([nombre, valor]) => nombre === 'Responsable' && valor === 'Persona elegida'));
  assert(!JSON.stringify(criterios).includes(personaAuditoria));
  assert(!JSON.stringify(hojasAuditoria(reporte)).includes(reporte.exportacionId));
});

test('el resumen acota textos y cambios secundarios sin volcar JSON ni repetir el formulario de un alta', () => {
  const cambios = [
    { campo: 'nombre', etiqueta: 'Nombre', anterior: 'Anterior', nuevo: 'Nuevo' },
    { campo: 'telefono', etiqueta: 'Teléfono', anterior: '******1234', nuevo: '******9876' },
    { campo: 'observaciones', etiqueta: 'Observaciones', anterior: 'Antes', nuevo: 'Después' },
    { campo: 'respuestas', etiqueta: 'Respuestas', anterior: 'Texto anterior', nuevo: { dato: 'JSON completo' } },
  ];
  const evento = eventoAuditoria({ descripcion: 'Descripción extensa '.repeat(200), cambios_legibles: cambios });
  const detalle = detalleAuditoria(evento);
  assert(detalle.includes('Nombre: Anterior → Nuevo'));
  assert(detalle.includes('Otros cambios disponibles'));
  assert(detalle.includes('…'));
  assert(detalle.length < 650);
  assert(!detalle.includes('JSON completo'));
  const alta = detalleAuditoria({ ...evento, operacion: 'INSERT', descripcion: 'Registró la cuenta de prueba.' });
  assert.equal(alta, 'Registró la cuenta de prueba.');
  assert.equal(textoReporte(personaAuditoria, 90, 'Sin nombre'), 'Sin nombre');
});

test('el PDF real conserva tipografía Unicode y produce varias páginas con un nombre y MIME correctos', async () => {
  const eventos = Array.from({ length: 32 }, (_, i) => eventoAuditoria({ id: 200 - i,
    registro_etiqueta: 'Registro de prueba ' + i, descripcion: 'Revisión de la cuenta: México, asignación y ubicación.' }));
  const reporte = reporteEjemplo({ eventos, eventos_exportados: eventos.length, eventos_coincidentes: eventos.length });
  const archivo = await crearArchivoAuditoria(reporte, { fuenteBase64 });
  const bytes = Buffer.from(await archivo.arrayBuffer());
  assert.equal(archivo.type, 'application/pdf');
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  assert((bytes.toString('latin1').match(/\/Type \/Page\b/g) || []).length > 1);
  assert(nombreArchivoAuditoria(reporte).endsWith('.pdf'));
  assert(bytes.length > 1000);
});

test('no se presenta una respuesta CSV o Excel como si fuera una exportación PDF registrada', async () => {
  assert.throws(() => normalizarExportacionAuditoria(exportacionAuditoria({ formato: 'csv' }), filtrosAuditoria, 'pdf'));
  assert.throws(() => normalizarExportacionAuditoria(exportacionAuditoria({ formato: 'xlsx' }), filtrosAuditoria, 'pdf'));
  await assert.rejects(crearArchivoAuditoria({ ...reporteEjemplo(), formato: 'csv' }), /PDF o Excel/);
});

test('los resultados vacíos y parciales conservan su alcance; la cancelación evita generar el PDF', async () => {
  const vacio = reporteEjemplo({ eventos: [], eventos_exportados: 0, eventos_coincidentes: 0 });
  assert((await crearArchivoAuditoria(vacio, { fuenteBase64 })).size > 1000);
  const parcial = reporteEjemplo({ eventos_coincidentes: 2, maximo: 1, truncado: true });
  assert(criteriosAuditoria(parcial).some(([, valor]) => String(valor).startsWith('PARCIAL:')));
  const control = new AbortController(); control.abort();
  await assert.rejects(crearArchivoAuditoria(parcial, { fuenteBase64, signal: control.signal }), { name: 'AbortError' });
});
