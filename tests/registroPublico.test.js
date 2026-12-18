/**
 * Pruebas del registro público de reclamos.
 *
 * Cubren la asignación del código único, la auditoría del ingreso y la
 * detección y asociación automática de reclamos repetidos del mismo cliente
 * y número de pedido dentro de la ventana de 7 días.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const request = require('supertest');

const { createTestDb, resetTables, createComplaint } = require('./helpers/db');
const { createClock, createTestApp } = require('./helpers/app');

const CONTACTO = 'cliente.reclamo@example.com';
const NOMBRE = 'Ana González';
const DESCRIPCION = 'El pedido llegó con el producto dañado';
const NUMERO_PEDIDO = 'P-100';

const HORA = 60 * 60 * 1000;

/**
 * Prepara la base en memoria y la aplicación de pruebas.
 * @returns {Promise<{db: object, app: object, clock: object}>} Recursos de la prueba.
 */
async function preparar() {
  const db = await createTestDb();
  const clock = createClock('2026-03-05T12:00:00Z');
  const app = createTestApp({ db, clock });

  await resetTables(db);

  return { db, app, clock };
}

/**
 * Construye los datos válidos del formulario público.
 * @param {object} [extra] Campos que reemplazan los valores por defecto.
 * @returns {object} Datos del formulario.
 */
function formulario(extra = {}) {
  return {
    nombre: NOMBRE,
    contacto: CONTACTO,
    canal: 'Web',
    descripcion: DESCRIPCION,
    numero_pedido: NUMERO_PEDIDO,
    ...extra,
  };
}

/**
 * Devuelve el reclamo almacenado con el código indicado.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} codigo Código del reclamo.
 * @returns {Promise<object>} Reclamo almacenado.
 */
async function reclamoPorCodigo(db, codigo) {
  const { rows } = await db.query(
    `SELECT id, codigo_unico, estado_actual, cliente_id, numero_pedido, reclamo_asociado_id
       FROM RECLAMO WHERE codigo_unico = $1`,
    [codigo],
  );
  return rows[0];
}

test('El primer reclamo se registra como RC-0001, en estado Nuevo y con auditoría', async () => {
  const { db, app } = await preparar();

  const respuesta = await request(app).post('/reclamos').send(formulario());

  assert.equal(respuesta.status, 201);
  assert.match(respuesta.text, /RC-0001/);

  const reclamo = await reclamoPorCodigo(db, 'RC-0001');
  assert.equal(reclamo.estado_actual, 'Nuevo');
  assert.equal(reclamo.reclamo_asociado_id, null);

  const { rows: historial } = await db.query(
    `SELECT estado_anterior, estado_nuevo, justificacion FROM HISTORIAL_ESTADO WHERE reclamo_id = $1`,
    [reclamo.id],
  );
  assert.equal(historial.length, 1);
  assert.equal(historial[0].estado_nuevo, 'Nuevo');
});

test('Los reclamos sucesivos reciben códigos consecutivos', async () => {
  const { db, app } = await preparar();

  await request(app).post('/reclamos').send(formulario());
  await request(app).post('/reclamos').send(formulario({ contacto: 'otro.cliente@example.com' }));
  await request(app).post('/reclamos').send(formulario({ contacto: 'tercer.cliente@example.com' }));

  const { rows } = await db.query('SELECT codigo_unico FROM RECLAMO ORDER BY id ASC');
  assert.deepEqual(
    rows.map((fila) => fila.codigo_unico),
    ['RC-0001', 'RC-0002', 'RC-0003'],
  );
});

test('Un reclamo repetido dentro de 7 días queda asociado al reclamo anterior', async () => {
  const { db, app, clock } = await preparar();

  const previo = await createComplaint(db, {
    codigo: 'RC-0001',
    contacto: CONTACTO,
    numeroPedido: NUMERO_PEDIDO,
    fechaRegistro: new Date(clock.now().getTime() - 3 * 24 * HORA).toISOString(),
  });

  const respuesta = await request(app).post('/reclamos').send(formulario());

  assert.equal(respuesta.status, 201);

  const reclamo = await reclamoPorCodigo(db, 'RC-0002');
  assert.equal(reclamo.reclamo_asociado_id, previo.id);

  // La confirmación informa al cliente que su reclamo quedó vinculado.
  assert.match(respuesta.text, /reclamo-asociado/);
  assert.match(respuesta.text, /RC-0001/);

  // El cliente no se duplica: se reutiliza el registro existente.
  const { rows: clientes } = await db.query('SELECT id FROM CLIENTE');
  assert.equal(clientes.length, 1);
  assert.equal(clientes[0].id, previo.cliente_id);
});

test('Un reclamo repetido con más de 7 días no queda asociado', async () => {
  const { db, app, clock } = await preparar();

  await createComplaint(db, {
    codigo: 'RC-0001',
    contacto: CONTACTO,
    numeroPedido: NUMERO_PEDIDO,
    fechaRegistro: new Date(clock.now().getTime() - 10 * 24 * HORA).toISOString(),
  });

  const respuesta = await request(app).post('/reclamos').send(formulario());

  assert.equal(respuesta.status, 201);

  const reclamo = await reclamoPorCodigo(db, 'RC-0002');
  assert.equal(reclamo.reclamo_asociado_id, null);
  assert.doesNotMatch(respuesta.text, /reclamo-asociado/);
});

test('Un reclamo con otro número de pedido no queda asociado', async () => {
  const { db, app, clock } = await preparar();

  await createComplaint(db, {
    codigo: 'RC-0001',
    contacto: CONTACTO,
    numeroPedido: 'P-100',
    fechaRegistro: new Date(clock.now().getTime() - 1 * 24 * HORA).toISOString(),
  });

  const respuesta = await request(app).post('/reclamos').send(formulario({ numero_pedido: 'P-200' }));

  assert.equal(respuesta.status, 201);

  const reclamo = await reclamoPorCodigo(db, 'RC-0002');
  assert.equal(reclamo.reclamo_asociado_id, null);
  assert.doesNotMatch(respuesta.text, /reclamo-asociado/);
});

test('Un reclamo sin número de pedido no queda asociado', async () => {
  const { db, app } = await preparar();

  const respuesta = await request(app)
    .post('/reclamos')
    .send(formulario({ numero_pedido: '' }));

  assert.equal(respuesta.status, 201);

  const reclamo = await reclamoPorCodigo(db, 'RC-0001');
  assert.equal(reclamo.reclamo_asociado_id, null);
});
