const test = require('node:test');
const assert = require('node:assert/strict');

const {
  formatearCodigo,
  siguienteCodigo,
  extraerSecuencia,
} = require('../src/domain/codigo');

test('formatearCodigo genera el código con el prefijo RC y cero a la izquierda', () => {
  assert.equal(formatearCodigo(1), 'RC-0001');
  assert.equal(formatearCodigo(2), 'RC-0002');
  assert.equal(formatearCodigo(42), 'RC-0042');
  assert.equal(formatearCodigo(1234), 'RC-1234');
});

test('formatearCodigo rechaza secuencias no numéricas', () => {
  assert.throws(() => formatearCodigo('abc'), /secuencia/i);
  assert.throws(() => formatearCodigo(0), /secuencia/i);
});

test('el primer código de una instalación es RC-0001', () => {
  assert.equal(siguienteCodigo([]), 'RC-0001');
});

test('después de RC-0001 y RC-0002 el siguiente código es RC-0003', () => {
  assert.equal(siguienteCodigo(['RC-0001', 'RC-0002']), 'RC-0003');
});

test('siguienteCodigo ignora códigos con formato inesperado', () => {
  assert.equal(siguienteCodigo(['LEGACY-12', 'RC-0007']), 'RC-0008');
});

test('extraerSecuencia devuelve el número del código o null', () => {
  assert.equal(extraerSecuencia('RC-0003'), 3);
  assert.equal(extraerSecuencia('rc-0003'), 3);
  assert.equal(extraerSecuencia('OTRO-1'), null);
});
