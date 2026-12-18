const test = require('node:test');
const assert = require('node:assert/strict');

const {
  sanitizeReclamo,
  sanitizarReclamos,
  puedeVerContacto,
  ROL_ATENCION_CLIENTE,
  ROL_JEFA_SERVICIO,
} = require('../src/domain/sanitizacion');

const RECLAMO = {
  codigo_unico: 'RC-0001',
  nombre_completo: 'Ana González',
  dato_contacto: 'ana@example.com',
  tipo_contacto: 'Correo',
  descripcion: 'Producto dañado',
};

test('el equipo de atención y la Jefa de Servicio pueden ver el contacto', () => {
  assert.equal(puedeVerContacto(ROL_ATENCION_CLIENTE), true);
  assert.equal(puedeVerContacto(ROL_JEFA_SERVICIO), true);
});

test('el Gerente de Operaciones no puede ver el contacto', () => {
  assert.equal(puedeVerContacto('Gerente de Operaciones'), false);
});

test('el rol de gerencia no recibe dato_contacto ni tipo_contacto', () => {
  const sanitizado = sanitizeReclamo(RECLAMO, 'Gerente de Operaciones');

  assert.equal('dato_contacto' in sanitizado, false);
  assert.equal('tipo_contacto' in sanitizado, false);
  assert.equal(sanitizado.codigo_unico, 'RC-0001');
  assert.equal(sanitizado.nombre_completo, 'Ana González');
});

test('los roles de soporte reciben los datos de contacto', () => {
  for (const rol of [ROL_ATENCION_CLIENTE, ROL_JEFA_SERVICIO]) {
    const sanitizado = sanitizeReclamo(RECLAMO, rol);

    assert.equal(sanitizado.dato_contacto, 'ana@example.com');
    assert.equal(sanitizado.tipo_contacto, 'Correo');
  }
});

test('la sanitización no modifica el reclamo original', () => {
  const original = { ...RECLAMO };
  sanitizeReclamo(original, 'Gerente de Operaciones');

  assert.equal(original.dato_contacto, 'ana@example.com');
  assert.equal(original.tipo_contacto, 'Correo');
});

test('la sanitización de una lista aplica la misma regla a cada reclamo', () => {
  const lista = sanitizarReclamos([RECLAMO, RECLAMO], 'Gerente de Operaciones');

  assert.equal(lista.length, 2);
  for (const reclamo of lista) {
    assert.equal('dato_contacto' in reclamo, false);
    assert.equal('tipo_contacto' in reclamo, false);
  }
});
