/**
 * Pruebas del aviso destacado de alerta de plazo.
 *
 * Se verifica que el aviso mostrado al equipo de atención provenga de las
 * alertas pendientes registradas en `ALERTA_PLAZO`: muestra el código del
 * reclamo y las horas que faltan para el límite de 48 horas, no aparece
 * cuando no hay alertas pendientes y desaparece cuando el agente atiende
 * la alerta.
 */

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { createComplaint, createTestDb, createUser } = require('./helpers/db');
const { createClock, createTestApp, iniciarSesion } = require('./helpers/app');
const { escanear } = require('../src/services/slaScanner');

/** Momento de referencia: 36 horas después del registro del reclamo. */
const AHORA = new Date('2026-03-07T08:00:00.000Z');

/** Credenciales del agente de atención usado en las pruebas. */
const CREDENCIALES = { correo: 'agente@tienda.cl', contrasena: 'ClaveSegura1' };

/**
 * Prepara la base con un agente, un reclamo y la alerta preventiva pendiente.
 * @returns {Promise<{db: object, clock: object, app: object, agente: object}>} Contexto de la prueba.
 */
async function escenarioConAlertaPendiente() {
  const db = await createTestDb();
  await createUser(db, {
    nombre: 'Agente de Prueba',
    ...CREDENCIALES,
    rol: 'Atención al Cliente',
  });
  await createComplaint(db, {
    codigo: 'RC-0012',
    estado: 'Nuevo',
    fechaRegistro: '2026-03-05T20:00:00Z',
  });

  await escanear(AHORA, { db });

  const clock = createClock(AHORA);
  const app = createTestApp({ db, clock });
  const agente = await iniciarSesion(app, CREDENCIALES);

  return { db, clock, app, agente };
}

test('el panel muestra el aviso destacado con el código y las horas restantes', async () => {
  const { app, agente } = await escenarioConAlertaPendiente();

  const respuesta = await agente.get('/interno/reclamos');

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /RC-0012/);
  assert.match(respuesta.text, /12 h para el límite de 48 horas/);
  assert.match(respuesta.text, /id="avisos-alertas"/);
});

test('no se muestra aviso destacado cuando no hay alertas pendientes', async () => {
  const db = await createTestDb();
  await createUser(db, {
    nombre: 'Agente de Prueba',
    ...CREDENCIALES,
    rol: 'Atención al Cliente',
  });
  await createComplaint(db, {
    codigo: 'RC-0013',
    estado: 'Nuevo',
    fechaRegistro: '2026-03-07T06:00:00Z',
  });

  const clock = createClock(AHORA);
  const app = createTestApp({ db, clock });
  const agente = await iniciarSesion(app, CREDENCIALES);

  const respuesta = await agente.get('/interno/reclamos');

  assert.equal(respuesta.status, 200);
  assert.doesNotMatch(respuesta.text, /id="avisos-alertas"/);
  assert.doesNotMatch(respuesta.text, /para el límite de 48 horas/);
});

test('el agente puede atender la alerta y el aviso deja de mostrarse', async () => {
  const { db, app, agente } = await escenarioConAlertaPendiente();

  const pendientes = await agente.get('/api/alertas/pendientes');

  assert.equal(pendientes.status, 200);
  assert.equal(pendientes.body.avisos.length, 1);
  assert.equal(pendientes.body.avisos[0].codigo_unico, 'RC-0012');
  assert.equal(pendientes.body.avisos[0].horas_restantes, 12);

  const atender = await agente.post('/interno/alertas/1/atender');

  assert.equal(atender.status, 302);
  assert.equal(atender.headers.location, '/interno/reclamos');

  const { rows } = await db.query('SELECT atendida FROM ALERTA_PLAZO WHERE id = 1');
  assert.equal(rows[0].atendida, true);

  const despues = await agente.get('/interno/reclamos');

  assert.doesNotMatch(despues.text, /id="avisos-alertas"/);
});

test('la API expone las alertas pendientes con el código y las horas transcurridas', async () => {
  const { agente } = await escenarioConAlertaPendiente();

  const respuesta = await agente.get('/api/alertas/pendientes');

  assert.equal(respuesta.status, 200);
  assert.equal(respuesta.body.avisos.length, 1);
  assert.equal(respuesta.body.avisos[0].codigo_unico, 'RC-0012');
  assert.equal(respuesta.body.avisos[0].horas_transcurridas, 36);
  assert.equal(respuesta.body.avisos[0].limite_horas_sla, 48);
});

test('atender una alerta inexistente responde con error y no con estado 500', async () => {
  const { agente } = await escenarioConAlertaPendiente();

  const respuesta = await agente.post('/api/alertas/999/atender');

  assert.equal(respuesta.status, 404);
});
