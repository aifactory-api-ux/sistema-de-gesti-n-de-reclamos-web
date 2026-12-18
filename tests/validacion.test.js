const test = require('node:test');
const assert = require('node:assert/strict');

const { validarReclamoPublico, validarRespuesta } = require('../src/domain/validacion');

const RECLAMO_COMPLETO = {
  nombre: 'Ana González',
  contacto: 'ana@example.com',
  canal: 'Web',
  descripcion: 'El pedido llegó con el producto dañado',
  numero_pedido: 'P-100',
};

/**
 * Devuelve el error asociado a un campo del resultado de validación.
 * @param {{campo: string}[]} errores Errores devueltos por la validación.
 * @param {string} campo Campo buscado.
 * @returns {object|undefined} Error del campo o undefined.
 */
function errorDeCampo(errores, campo) {
  return errores.find((error) => error.campo === campo);
}

test('un reclamo completo no produce errores', () => {
  assert.deepEqual(validarReclamoPublico(RECLAMO_COMPLETO), []);
});

test('el número de pedido es opcional', () => {
  const errores = validarReclamoPublico({ ...RECLAMO_COMPLETO, numero_pedido: '' });
  assert.deepEqual(errores, []);
});

test('cada campo obligatorio ausente produce su propio mensaje', () => {
  const errores = validarReclamoPublico({});

  assert.equal(errores.length, 4);
  assert.equal(errorDeCampo(errores, 'nombre').mensaje, 'El nombre es obligatorio.');
  assert.equal(errorDeCampo(errores, 'contacto').mensaje, 'El contacto es obligatorio.');
  assert.equal(errorDeCampo(errores, 'canal').mensaje, 'El canal es obligatorio.');
  assert.equal(errorDeCampo(errores, 'descripcion').mensaje, 'La descripción es obligatoria.');
});

test('el contacto debe ser una dirección de correo electrónico válida', () => {
  const errores = validarReclamoPublico({ ...RECLAMO_COMPLETO, contacto: 'not-an-email' });

  assert.equal(errores.length, 1);
  assert.equal(errorDeCampo(errores, 'contacto').mensaje, 'El contacto debe ser una dirección de correo electrónico válida.');
});

test('el canal debe pertenecer al catálogo Correo, WhatsApp y Web', () => {
  const errores = validarReclamoPublico({ ...RECLAMO_COMPLETO, canal: 'Telegram' });

  assert.equal(errores.length, 1);
  assert.match(errorDeCampo(errores, 'canal').mensaje, /Correo, WhatsApp, Web/);
});

test('los espacios en blanco no cuentan como valor informado', () => {
  const errores = validarReclamoPublico({ ...RECLAMO_COMPLETO, descripcion: '   ' });

  assert.equal(errorDeCampo(errores, 'descripcion').mensaje, 'La descripción es obligatoria.');
});

test('una respuesta vacía es rechazada con un mensaje específico', () => {
  assert.deepEqual(validarRespuesta(''), [
    { campo: 'respuesta', mensaje: 'La respuesta es obligatoria.' },
  ]);
  assert.deepEqual(validarRespuesta('   '), [
    { campo: 'respuesta', mensaje: 'La respuesta es obligatoria.' },
  ]);
});

test('una respuesta con contenido es aceptada', () => {
  assert.deepEqual(validarRespuesta('Reenviamos el producto por courier'), []);
});
