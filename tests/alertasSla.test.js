/**
 * Pruebas del escáner de SLA.
 *
 * Se verifica el comportamiento observable de la alerta preventiva: se
 * genera y se persiste al alcanzar las 36 horas, no se genera por debajo del
 * umbral, no se genera para reclamos ya respondidos y no se duplica cuando
 * el escáner corre más de una vez.
 */

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { createComplaint, createTestDb } = require('./helpers/db');
const { MailerMemoria } = require('../src/services/mailerMemoria');
const { escanear } = require('../src/services/slaScanner');

/** Dirección interna que recibe las alertas en las pruebas. */
const CORREO_ALERTA = 'soporte@tienda.example';

/** Momento de referencia del escaneo en las pruebas. */
const AHORA = new Date('2026-03-07T08:00:00.000Z');

/**
 * Devuelve las alertas persistidas para un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<object[]>} Alertas registradas.
 */
async function alertasDe(db, reclamoId) {
  const { rows } = await db.query(
    'SELECT * FROM ALERTA_PLAZO WHERE reclamo_id = $1 ORDER BY id ASC',
    [reclamoId],
  );
  return rows;
}

test('se genera y persiste una alerta preventiva al alcanzar las 36 horas', async () => {
  const db = await createTestDb();
  const reclamo = await createComplaint(db, {
    codigo: 'RC-0012',
    estado: 'Nuevo',
    fechaRegistro: '2026-03-05T20:00:00Z',
  });

  const generadas = await escanear(AHORA, { db });

  assert.equal(generadas.length, 1);

  const alertas = await alertasDe(db, reclamo.id);

  assert.equal(alertas.length, 1);
  assert.equal(Number(alertas[0].horas_transcurridas), 36);
  assert.equal(alertas[0].tipo_alerta, 'preventiva');
  assert.equal(new Date(alertas[0].fecha_generacion).toISOString(), AHORA.toISOString());
  assert.equal(alertas[0].atendida, false);
});

test('no se genera alerta para un reclamo con menos de 36 horas', async () => {
  const db = await createTestDb();
  await createComplaint(db, {
    codigo: 'RC-0020',
    estado: 'Nuevo',
    fechaRegistro: '2026-03-06T12:00:00Z',
  });

  const generadas = await escanear(AHORA, { db });

  assert.equal(generadas.length, 0);
  assert.equal((await alertasDe(db, 1)).length, 0);
});

test('no se genera alerta para un reclamo ya respondido', async () => {
  const db = await createTestDb();
  await createComplaint(db, {
    codigo: 'RC-0030',
    estado: 'Respondido',
    fechaRegistro: '2026-03-05T16:00:00Z',
  });

  const generadas = await escanear(AHORA, { db });

  assert.equal(generadas.length, 0);
  assert.equal((await alertasDe(db, 1)).length, 0);
});

test('el escaneo no duplica la alerta de un reclamo ya notificado', async () => {
  const db = await createTestDb();
  const reclamo = await createComplaint(db, {
    codigo: 'RC-0040',
    estado: 'En revisión',
    fechaRegistro: '2026-03-05T20:00:00Z',
  });

  await escanear(AHORA, { db });
  const generadas = await escanear(new Date('2026-03-07T09:00:00.000Z'), { db });

  assert.equal(generadas.length, 0);
  assert.equal((await alertasDe(db, reclamo.id)).length, 1);
});

test('el escaneo notifica por correo al equipo interno con el código del reclamo', async () => {
  const db = await createTestDb();
  const mailer = new MailerMemoria();
  await createComplaint(db, {
    codigo: 'RC-0050',
    estado: 'Nuevo',
    fechaRegistro: '2026-03-05T20:00:00Z',
  });

  await escanear(AHORA, { db, mailer, alertaEmail: CORREO_ALERTA });

  const enviados = mailer.obtenerEnviados();

  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].to, CORREO_ALERTA);
  assert.match(enviados[0].body, /RC-0050/);
  assert.match(enviados[0].body, /12/);
});
