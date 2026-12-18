/**
 * Adaptador de base de datos en memoria basado en `pg-mem`.
 *
 * Expone la misma interfaz `query(sql, params)` que el pool de
 * PostgreSQL, de modo que los repositorios puedan ejecutarse sin un
 * servidor de base de datos disponible (entorno de pruebas y revisión
 * estática del contenedor).
 */

const fs = require('node:fs');
const path = require('node:path');

const { newDb } = require('pg-mem');

const RUTA_SCHEMA = path.join(__dirname, 'schema.sql');

/**
 * Crea un adaptador en memoria con el esquema del contrato ya aplicado.
 * @returns {{query: Function, close: Function}} Adaptador con la interfaz de acceso a datos.
 */
function createMemoryAdapter() {
  const memoria = newDb({ autoCreateForeignKeyIndices: true });
  const esquema = fs.readFileSync(RUTA_SCHEMA, 'utf8');

  memoria.public.none(esquema);

  const { Pool } = memoria.adapters.createPg();
  const pool = new Pool();

  return {
    /**
     * Ejecuta una consulta parametrizada.
     * @param {string} sql Sentencia SQL con marcadores de posición.
     * @param {unknown[]} [params] Valores de los parámetros.
     * @returns {Promise<{rows: object[], rowCount: number}>} Resultado de la consulta.
     */
    query: (sql, params = []) => pool.query(sql, params),
    /**
     * Cierra el pool en memoria.
     * @returns {Promise<void>} Promise resuelta al cerrar la conexión.
     */
    close: () => pool.end(),
  };
}

module.exports = { createMemoryAdapter, RUTA_SCHEMA };
