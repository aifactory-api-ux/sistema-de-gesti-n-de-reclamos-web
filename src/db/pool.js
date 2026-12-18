/**
 * Pool de conexiones a PostgreSQL.
 *
 * Expone la misma interfaz `query(sql, params)` que el adaptador en
 * memoria, de modo que los repositorios sirvan tanto contra el servidor de
 * base de datos del contenedor y de Amazon RDS como contra la base en
 * memoria de las pruebas.
 */

'use strict';

const { Pool } = require('pg');

const { config } = require('../config');

/** Máximo de conexiones simultáneas del pool. */
const MAXIMO_CONEXIONES = 10;

/**
 * Construye las opciones de conexión del pool.
 *
 * Se prioriza `DATABASE_URL` cuando está definida; en caso contrario se
 * usan las variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y
 * `PGPASSWORD`.
 * @param {object} [configuracion] Configuración de la aplicación.
 * @returns {object} Opciones aceptadas por el pool de `pg`.
 * @throws {Error} Cuando no hay datos suficientes para conectarse.
 */
function construirOpcionesPool(configuracion = config) {
  const { databaseUrl, pg } = configuracion;

  if (!databaseUrl && !pg.password) {
    throw new Error(
      'Falta la configuración de la base de datos: define la variable de entorno DATABASE_URL o las variables PGHOST, PGDATABASE, PGUSER y PGPASSWORD.',
    );
  }

  const opciones = {
    max: MAXIMO_CONEXIONES,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  };

  if (databaseUrl) {
    opciones.connectionString = databaseUrl;
    return opciones;
  }

  return {
    ...opciones,
    host: pg.host,
    port: pg.port,
    database: pg.database,
    user: pg.user,
    password: pg.password,
  };
}

/**
 * Crea el pool de conexiones y lo expone con la interfaz de la aplicación.
 * @param {object} [configuracion] Configuración de la aplicación.
 * @returns {{query: Function, close: Function}} Adaptador de acceso a datos.
 */
function createPool(configuracion = config) {
  const pool = new Pool(construirOpcionesPool(configuracion));

  // Un fallo puntual de conexión no debe dejar el proceso sin control:
  // `pg` reintenta la conexión y solo se registra el incidente.
  pool.on('error', (error) => {
    console.error('Error inesperado en el pool de PostgreSQL:', error.message);
  });

  return {
    /**
     * Ejecuta una consulta parametrizada.
     * @param {string} sql Sentencia SQL con marcadores de posición.
     * @param {unknown[]} [params] Valores de los parámetros.
     * @returns {Promise<{rows: object[], rowCount: number}>} Resultado de la consulta.
     */
    query: (sql, params = []) => pool.query(sql, params),
    /**
     * Cierra el pool y libera las conexiones abiertas.
     * @returns {Promise<void>} Promise resuelta al cerrar el pool.
     */
    close: () => pool.end(),
  };
}

module.exports = { MAXIMO_CONEXIONES, construirOpcionesPool, createPool };
