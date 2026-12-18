/**
 * Aplicación del esquema de la base de datos.
 *
 * El esquema del contrato se aplica de forma idempotente: todas las
 * sentencias usan `IF NOT EXISTS` y las siembras de roles y canales
 * ignoran los conflictos. Así, el contenedor puede ejecutar las
 * migraciones en cada arranque sin duplicar datos.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const { createPool } = require('./pool');

/** Ruta del archivo con el esquema del contrato. */
const RUTA_ESQUEMA = path.join(__dirname, 'schema.sql');

/**
 * Aplica el esquema sobre la base de datos indicada.
 * @param {{query: Function}} db Adaptador de acceso a datos.
 * @returns {Promise<void>} Promise resuelta cuando el esquema quedó aplicado.
 */
async function aplicarMigraciones(db) {
  const esquema = fs.readFileSync(RUTA_ESQUEMA, 'utf8');

  // El esquema se envía como una sola sentencia: PostgreSQL lo ejecuta con
  // el protocolo simple, que admite varias sentencias separadas por `;`.
  await db.query(esquema);
}

/**
 * Aplica el esquema sobre la base de datos configurada y cierra el pool.
 * @returns {Promise<void>} Promise resuelta al terminar la migración.
 */
async function main() {
  const db = createPool();

  try {
    await aplicarMigraciones(db);
    console.log('Esquema de la base de datos aplicado correctamente.');
  } finally {
    await db.close();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error('No fue posible aplicar el esquema de la base de datos:', error.message);
    process.exit(1);
  });
}

module.exports = { RUTA_ESQUEMA, aplicarMigraciones, main };
