const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ESTADOS,
  LISTA_ESTADOS,
  TRANSICIONES_PERMITIDAS,
  esTransicionValida,
  esEstadoValido,
} = require('../src/domain/estados');

test('el catálogo de estados contiene los cinco estados del reclamo', () => {
  assert.deepEqual(LISTA_ESTADOS, [
    'Nuevo',
    'En revisión',
    'Respondido',
    'Cerrado',
    'Escalado',
  ]);
  assert.equal(ESTADOS.NUEVO, 'Nuevo');
  assert.equal(ESTADOS.EN_REVISION, 'En revisión');
  assert.equal(ESTADOS.RESPONDIDO, 'Respondido');
  assert.equal(ESTADOS.CERRADO, 'Cerrado');
  assert.equal(ESTADOS.ESCALADO, 'Escalado');
});

test('el mapa de transicionesPermitidas declara solo los destinos del flujo', () => {
  assert.deepEqual(TRANSICIONES_PERMITIDAS, {
    Nuevo: ['En revisión'],
    'En revisión': ['Respondido'],
    Respondido: ['Cerrado', 'Escalado'],
    Cerrado: [],
    Escalado: [],
  });
});

test('son válidas las transiciones del flujo estándar', () => {
  assert.equal(esTransicionValida('Nuevo', 'En revisión'), true);
  assert.equal(esTransicionValida('En revisión', 'Respondido'), true);
  assert.equal(esTransicionValida('Respondido', 'Cerrado'), true);
  assert.equal(esTransicionValida('Respondido', 'Escalado'), true);
});

test('toda otra combinación de estados es rechazada', () => {
  const estados = LISTA_ESTADOS;
  const validas = new Set(['Nuevo|En revisión', 'En revisión|Respondido', 'Respondido|Cerrado', 'Respondido|Escalado']);

  for (const desde of estados) {
    for (const hacia of estados) {
      if (validas.has(`${desde}|${hacia}`)) {
        continue;
      }
      assert.equal(
        esTransicionValida(desde, hacia),
        false,
        `La transición ${desde} -> ${hacia} no debe estar permitida`,
      );
    }
  }
});

test('el reclamo escalado es un estado terminal', () => {
  assert.equal(esTransicionValida('Escalado', 'Cerrado'), false);
  assert.equal(esTransicionValida('Escalado', 'Respondido'), false);
  assert.equal(esTransicionValida('Escalado', 'En revisión'), false);
  assert.equal(esTransicionValida('Escalado', 'Nuevo'), false);
});

test('esEstadoValido reconoce los estados del catálogo', () => {
  assert.equal(esEstadoValido('Nuevo'), true);
  assert.equal(esEstadoValido('Pendiente'), false);
});
