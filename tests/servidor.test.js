/**
 * Pruebas del arranque de la aplicación y del acceso a la base de datos.
 *
 * Se verifica el comportamiento observable: las opciones de conexión, la
 * aplicación del esquema y la puesta en marcha del servidor HTTP sin
 * depender de un servidor de base de datos real.
 */

'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

const { aplicarMigraciones } = require('../src/db/migrate');
const { construirOpcionesPool } = require('../src/db/pool');
const { iniciar } = require('../src/server');

/**
 * Crea una configuración de base de datos de prueba.
 * @param {{password?: string, databaseUrl?: string}} [ajustes] Valores a alterar.
 * @returns {object} Configuración con la forma esperada por el pool.
 */
function crearConfig(ajustes = {}) {
  return {
    databaseUrl: ajustes.databaseUrl || '',
    pg: {
      host: 'localhost',
      port: 5432,
      database: 'gestion_reclamos',
      user: 'reclamos',
      password: ajustes.password || '',
    },
  };
}

test('el pool exige credenciales de base de datos', () => {
  assert.throws(
    () => construirOpcionesPool(crearConfig()),
    /Falta la configuración de la base de datos/,
  );
});

test('el pool usa la URL de conexión cuando está definida', () => {
  const opciones = construirOpcionesPool(
    crearConfig({ databaseUrl: 'postgresql://reclamos:clave@postgres:5432/gestion_reclamos' }),
  );

  assert.equal(
    opciones.connectionString,
    'postgresql://reclamos:clave@postgres:5432/gestion_reclamos',
  );
  assert.equal(opciones.host, undefined);
});

test('el pool arma la conexión con las variables PG cuando no hay URL', () => {
  const opciones = construirOpcionesPool(crearConfig({ password: 'secreto' }));

  assert.equal(opciones.host, 'localhost');
  assert.equal(opciones.port, 5432);
  assert.equal(opciones.database, 'gestion_reclamos');
  assert.equal(opciones.user, 'reclamos');
  assert.equal(opciones.password, 'secreto');
});

test('la migración envía el esquema del contrato a la base de datos', async () => {
  const consultas = [];
  const db = {
    query: async (sql) => {
      consultas.push(sql);
      return { rows: [], rowCount: 0 };
    },
  };

  await aplicarMigraciones(db);

  assert.equal(consultas.length, 1);
  assert.match(consultas[0], /CREATE TABLE IF NOT EXISTS RECLAMO/);
  assert.match(consultas[0], /CREATE TABLE IF NOT EXISTS ALERTA_PLAZO/);
  assert.match(consultas[0], /INSERT INTO ROL/);
});

test('el arranque aplica el esquema antes de escuchar', async () => {
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'secreto-de-sesion-pruebas';

  const consultas = [];
  const db = {
    query: async (sql) => {
      consultas.push(sql);
      return { rows: [], rowCount: 0 };
    },
    close: async () => {},
  };

  const { servidor } = await iniciar({ puerto: 0, db });

  try {
    assert.ok(consultas.length >= 1, 'El esquema debió aplicarse antes de levantar el servidor.');
    const direccion = servidor.address();
    assert.ok(direccion.port > 0, 'El servidor debió quedar escuchando en un puerto.');
  } finally {
    await new Promise((resolver) => servidor.close(resolver));
  }
});
