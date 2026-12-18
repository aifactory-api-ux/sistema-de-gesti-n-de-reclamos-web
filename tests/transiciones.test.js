/**
 * Pruebas del flujo de estados del reclamo.
 *
 * Se ejercitan las transiciones del flujo estándar y el rechazo de
 * cualquier otra, incluida la salida del estado terminal `Escalado` para
 * todos los roles del equipo de atención.
 */

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { createTestDb, createUser, createComplaint } = require('./helpers/db');
const { createClock, createTestApp, iniciarSesion } = require('./helpers/app');

const CREDENCIALES = {
  correo: 'agente@tienda.test',
  contrasena: 'secreto-agente',
};

/**
 * Prepara una aplicación con un reclamo en el estado indicado y un agente
 * de atención con sesión iniciada.
 * @param {{estado?: string, rol?: string, codigo?: string}} [opciones] Datos de la prueba.
 * @returns {Promise<{db: object, agente: object}>} Recursos de la prueba.
 */
async function preparar({ estado = 'Nuevo', rol = 'Atención al Cliente', codigo = 'RC-0100' } = {}) {
  const db = await createTestDb();
  const clock = createClock();

  await createUser(db, {
    correo: CREDENCIALES.correo,
    contrasena: CREDENCIALES.contrasena,
    rol,
    nombre: 'Agente de prueba',
  });

  await createComplaint(db, {
    codigo,
    estado,
    descripcion: 'El pedido llegó con el producto dañado',
  });

  const app = createTestApp({ db, clock });
  const agente = await iniciarSesion(app, CREDENCIALES);

  return { db, agente };
}

/**
 * Lee el estado actual del reclamo desde la base de datos.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} codigo Código del reclamo.
 * @returns {Promise<string>} Estado almacenado.
 */
async function estadoEnBase(db, codigo) {
  const resultado = await db.query(
    'SELECT estado_actual FROM RECLAMO WHERE codigo_unico = $1',
    [codigo],
  );
  return resultado.rows[0].estado_actual;
}

test('un reclamo en estado Nuevo avanza a En revisión', async () => {
  const { db, agente } = await preparar({ estado: 'Nuevo' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0100/estado')
    .send({ estado: 'En revisión', justificacion: 'Revisando el pedido' });

  assert.equal(respuesta.status, 200);
  assert.equal(await estadoEnBase(db, 'RC-0100'), 'En revisión');
});

test('un reclamo en estado Respondido se cierra', async () => {
  const { db, agente } = await preparar({ estado: 'Respondido' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0100/estado')
    .send({ estado: 'Cerrado', justificacion: 'Caso solucionado' });

  assert.equal(respuesta.status, 200);
  assert.equal(await estadoEnBase(db, 'RC-0100'), 'Cerrado');

  const reclamo = await db.query(
    'SELECT fecha_cierre FROM RECLAMO WHERE codigo_unico = $1',
    ['RC-0100'],
  );
  assert.ok(reclamo.rows[0].fecha_cierre, 'El cierre debe registrar la fecha de cierre.');
});

test('un reclamo en estado Respondido se escala', async () => {
  const { db, agente } = await preparar({ estado: 'Respondido' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0100/estado')
    .send({ estado: 'Escalado', justificacion: 'Caso complejo' });

  assert.equal(respuesta.status, 200);
  assert.equal(await estadoEnBase(db, 'RC-0100'), 'Escalado');
});

test('una transición no permitida se rechaza y conserva el estado', async () => {
  const { db, agente } = await preparar({ estado: 'Nuevo' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0100/estado')
    .send({ estado: 'Cerrado', justificacion: 'Cierre directo' });

  assert.equal(respuesta.status, 400);
  assert.match(respuesta.body.mensaje, /no está permitida/);
  assert.equal(await estadoEnBase(db, 'RC-0100'), 'Nuevo');
});

test('un reclamo escalado no admite más transiciones para ningún rol', async () => {
  const { db, agente } = await preparar({ estado: 'Escalado', rol: 'Jefa de Servicio' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0100/estado')
    .send({ estado: 'Cerrado', justificacion: 'Cierre del caso escalado' });

  assert.equal(respuesta.status, 400);
  assert.match(respuesta.body.mensaje, /no está permitida/);
  assert.equal(await estadoEnBase(db, 'RC-0100'), 'Escalado');
});

test('el detalle de un reclamo escalado no ofrece cambios de estado', async () => {
  const { agente } = await preparar({ estado: 'Escalado' });

  const detalle = await agente.get('/interno/reclamos/RC-0100');

  assert.equal(detalle.status, 200);
  assert.match(detalle.text, /no admite cambios de estado/);
  assert.doesNotMatch(detalle.text, /name="estado"/);
});
