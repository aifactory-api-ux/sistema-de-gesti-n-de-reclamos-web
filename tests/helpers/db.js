/**
 * Utilidades de base de datos para las pruebas.
 *
 * Cada prueba trabaja sobre una base en memoria nueva, con el esquema
 * del contrato ya aplicado y los roles y canales sembrados.
 */

const bcrypt = require('bcryptjs');

const { createMemoryAdapter } = require('../../src/db/adapter-pgmem');

/** Tablas que se vacían entre pruebas, en orden de dependencias. */
const TABLAS_TRANSPORTE = [
  'ALERTA_PLAZO',
  'RESPUESTA_RECLAMO',
  'HISTORIAL_ESTADO',
  'RECLAMO',
  'CLIENTE',
  'USUARIO',
];

/**
 * Crea una base de datos en memoria con el esquema aplicado.
 * @returns {Promise<{query: Function, close: Function}>} Adaptador de base de datos.
 */
async function createTestDb() {
  return createMemoryAdapter();
}

/**
 * Vacía las tablas de datos, conservando los roles y canales sembrados.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @returns {Promise<void>} Promise resuelta al limpiar las tablas.
 */
async function resetTables(db) {
  for (const tabla of TABLAS_TRANSPORTE) {
    await db.query(`DELETE FROM ${tabla}`);
  }
}

/**
 * Crea un usuario interno con su contraseña cifrada.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{nombre?: string, correo: string, contrasena: string, rol: string, activo?: boolean}} datos Datos del usuario.
 * @returns {Promise<object>} Usuario creado.
 */
async function createUser(db, { nombre, correo, contrasena, rol, activo = true }) {
  const { rows } = await db.query('SELECT id FROM ROL WHERE nombre = $1', [rol]);
  const rolId = rows[0].id;
  const hash = await bcrypt.hash(contrasena, 8);

  const resultado = await db.query(
    `INSERT INTO USUARIO (rol_id, nombre_completo, correo_electronico, contrasena_hash, activo)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, nombre_completo, correo_electronico, activo`,
    [rolId, nombre || correo, correo, hash, activo],
  );

  return { ...resultado.rows[0], rol };
}

/**
 * Crea un cliente y un reclamo asociado.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{codigo?: string, nombre?: string, contacto?: string, tipoContacto?: string, canal?: string, estado?: string, descripcion?: string, numeroPedido?: string, fechaRegistro?: string}} datos Datos del reclamo.
 * @returns {Promise<object>} Reclamo creado.
 */
async function createComplaint(db, {
  codigo = 'RC-0001',
  nombre = 'Ana González',
  contacto = 'ana.cliente@ejemplo.cl',
  tipoContacto = 'Correo',
  canal = 'Web',
  estado = 'Nuevo',
  descripcion = 'Producto dañado al llegar',
  numeroPedido = 'P-100',
  fechaRegistro = '2026-03-05T09:00:00Z',
} = {}) {
  const cliente = await db.query(
    `INSERT INTO CLIENTE (nombre_completo, dato_contacto, tipo_contacto, fecha_registro)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [nombre, contacto, tipoContacto, new Date(fechaRegistro)],
  );

  const canalRow = await db.query('SELECT id FROM CANAL_ORIGEN WHERE codigo = $1', [canal]);
  const registro = new Date(fechaRegistro);
  const limite = new Date(registro.getTime() + 48 * 60 * 60 * 1000);

  const reclamo = await db.query(
    `INSERT INTO RECLAMO
       (codigo_unico, cliente_id, canal_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, codigo_unico, estado_actual`,
    [codigo, cliente.rows[0].id, canalRow.rows[0].id, numeroPedido, descripcion, estado, registro, limite],
  );

  return { ...reclamo.rows[0], cliente_id: cliente.rows[0].id };
}

module.exports = {
  TABLAS_TRANSPORTE,
  createTestDb,
  resetTables,
  createUser,
  createComplaint,
};
