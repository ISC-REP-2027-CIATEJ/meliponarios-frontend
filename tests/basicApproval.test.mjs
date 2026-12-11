import test from 'node:test';
import assert from 'node:assert/strict';
import { minimumDataErrors, REVIEW_CHECKS, validateDecision } from '../src/features/fieldReviews/fieldReviewsModel.mjs';

const revisor = { roleId: 4, id: '00000000-0000-4000-8000-000000000001' };
const registro = {
  nombre: 'Meliponario de prueba', estado: 'en_revision', trabajadorRevisorId: revisor.id,
  abejas: [{ especieId: '00000000-0000-4000-8000-000000000002', nombre: 'Melipona beecheii', cajas: 2, jobones: 0 }],
  coordenadas: [20.7, -88.2],
};
const checks = Object.fromEntries(REVIEW_CHECKS.map(({ id }) => [id, true]));
const nota = 'Confirmación de datos básicos.';
const aprobacion = (galeria, actor = revisor, ficha = registro) =>
  validateDecision(ficha, actor, 'aprobar', { note: nota, checks, galeria });

test('la misma regla admite cero, una y cinco fotos verificadas y conserva el límite', () => {
  for (const n of [0, 1, 5]) {
    const galeria = { estado: 'lista', fotos: Array.from({ length: n }, (_, i) => ({ url: 'blob:foto-' + i })) };
    assert.deepEqual(aprobacion(galeria), []);
  }
  assert.match(aprobacion({ estado: 'lista', fotos: Array(6).fill({ url: 'blob:foto' }) })[0], /cero a cinco/);
});

test('una carga pendiente, no autorizada, fallida o incompleta no equivale a cero fotos', () => {
  for (const galeria of [null, { estado: 'permiso', fotos: [] }, { estado: 'conexion', fotos: [] },
    { estado: 'contrato', fotos: [] }, ...['ausente', 'vencida', 'permiso', 'archivo', 'conexion']
      .map(estado => ({ estado: 'lista', fotos: [{ estado }] }))]) {
    assert.equal(minimumDataErrors(registro, galeria).length, 1);
    assert.equal(aprobacion(galeria).length, 1);
  }
});

test('conserva revisor, vigencia, cuatro puntos y decisión de devolución o rechazo', () => {
  const galeria = { estado: 'lista', fotos: [] };
  assert.match(aprobacion(galeria, { ...revisor, id: 'otro' })[0], /no está disponible/);
  assert.match(aprobacion(galeria, { ...revisor, roleId: 3 })[0], /no está disponible/);
  assert.match(aprobacion(galeria, revisor, { ...registro, estado: 'aprobada' })[0], /no está disponible/);
  assert.match(validateDecision(registro, revisor, 'aprobar', { note: nota, galeria })[0], /Confirma los puntos/);
  for (const decision of ['correccion', 'rechazar']) {
    assert.deepEqual(validateDecision(registro, revisor, decision, { note: nota, galeria: { estado: 'permiso' } }), []);
  }
});
