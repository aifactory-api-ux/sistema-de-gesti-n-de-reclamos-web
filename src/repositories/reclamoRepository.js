/**
 * Repositorio de reclamos.
 *
 * Todas las consultas incluyen los datos de contacto del cliente: la
 * eliminación para los roles sin permiso se hace en la frontera de
 * serialización (`sanitizeReclamo`), no en el SQL, para que exista un
 * único punto de control sobre la regla de visibilidad.
 */

const { ESTADOS_ABIERTOS } = require('../domain/estados');

const SELECT_RECLAMO = `
  SELECT r.id,
         r.codigo_unico,
         r.numero_pedido,
         r.descripcion,
         r.estado_actual,
         r.fecha_registro,
         r.fecha_limite,
         r.fecha_cierre,
         r.cliente_id,
         r.ejecutivo_id,
         c.nombre_completo,
         c.dato_contacto,
         c.tipo_contacto,
         co.codigo AS canal,
         u.nombre_completo AS ejecutivo_nombre
    FROM RECLAMO r
    JOIN CLIENTE c ON c.id = r.cliente_id
    JOIN CANAL_ORIGEN co ON co.id = r.canal_id
    LEFT JOIN USUARIO u ON u.id = r.ejecutivo_id
`;

/** Orden por fecha de creación: el reclamo más reciente primero. */
const ORDEN_FECHA = 'ORDER BY r.fecha_registro DESC, r.id DESC';

/** Orden por urgencia de SLA: el vencimiento más próximo primero. */
const ORDEN_SLA = 'ORDER BY r.fecha_limite ASC, r.fecha_registro DESC, r.id DESC';

/**
 * Lista los reclamos, opcionalmente filtrados por estado y ordenados.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{estado?: string, orden?: string, desde?: Date, hasta?: Date}} [filtros] Filtros aplicados a la consulta.
 * @returns {Promise<object[]>} Reclamos encontrados.
 */
async function listComplaints(db, { estado, orden, desde, hasta } = {}) {
  const condiciones = [];
  const parametros = [];

  if (estado) {
    parametros.push(estado);
    condiciones.push(`r.estado_actual = $${parametros.length}`);
  }

  if (desde) {
    parametros.push(desde);
    condiciones.push(`r.fecha_registro >= $${parametros.length}`);
  }

  if (hasta) {
    parametros.push(hasta);
    condiciones.push(`r.fecha_registro <= $${parametros.length}`);
  }

  const where = condiciones.length ? ` WHERE ${condiciones.join(' AND ')}` : '';
  const order = orden === 'sla' ? ORDEN_SLA : ORDEN_FECHA;
  const { rows } = await db.query(`${SELECT_RECLAMO}${where} ${order}`, parametros);
  return rows;
}

/**
 * Lista los reclamos que siguen abiertos, es decir, en `Nuevo` o
 * `En revisión`, que son los estados donde el SLA continúa corriendo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @returns {Promise<object[]>} Reclamos abiertos, del más antiguo al más reciente.
 */
async function listOpenComplaints(db) {
  const marcadores = ESTADOS_ABIERTOS.map((_, indice) => `$${indice + 1}`).join(', ');
  const { rows } = await db.query(
    `SELECT r.id,
            r.codigo_unico,
            r.estado_actual,
            r.fecha_registro,
            r.fecha_limite
       FROM RECLAMO r
      WHERE r.estado_actual IN (${marcadores})
      ORDER BY r.fecha_registro ASC, r.id ASC`,
    ESTADOS_ABIERTOS,
  );
  return rows;
}

/**
 * Busca un reclamo por su código único.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} codigo Código del reclamo (RC-0001).
 * @returns {Promise<object|null>} Reclamo encontrado o null.
 */
async function findComplaintByCode(db, codigo) {
  const { rows } = await db.query(`${SELECT_RECLAMO} WHERE r.codigo_unico = $1`, [codigo]);
  return rows[0] || null;
}

/**
 * Busca un cliente por su dato de contacto, sin distinguir mayúsculas.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} contacto Correo o teléfono del cliente.
 * @returns {Promise<object|null>} Cliente encontrado o null.
 */
async function findClientByContacto(db, contacto) {
  const { rows } = await db.query(
    `SELECT id, nombre_completo, dato_contacto, tipo_contacto
       FROM CLIENTE
      WHERE LOWER(dato_contacto) = LOWER($1)`,
    [contacto],
  );
  return rows[0] || null;
}

/**
 * Inserta un cliente nuevo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{nombre: string, contacto: string, tipoContacto: string, fechaRegistro: Date}} cliente Datos del cliente.
 * @returns {Promise<object>} Cliente insertado.
 */
async function insertClient(db, { nombre, contacto, tipoContacto, fechaRegistro }) {
  const { rows } = await db.query(
    `INSERT INTO CLIENTE (nombre_completo, dato_contacto, tipo_contacto, fecha_registro)
     VALUES ($1, $2, $3, $4)
     RETURNING id, nombre_completo, dato_contacto, tipo_contacto`,
    [nombre, contacto, tipoContacto, fechaRegistro],
  );
  return rows[0];
}

/**
 * Busca el canal de origen por su código.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} codigo Código del canal (Correo, WhatsApp, Web).
 * @returns {Promise<object|null>} Canal encontrado o null.
 */
async function findCanalByCodigo(db, codigo) {
  const { rows } = await db.query('SELECT id, codigo FROM CANAL_ORIGEN WHERE codigo = $1', [
    codigo,
  ]);
  return rows[0] || null;
}

/**
 * Devuelve los códigos únicos ya registrados, para calcular el siguiente.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @returns {Promise<string[]>} Códigos registrados.
 */
async function listComplaintCodes(db) {
  const { rows } = await db.query('SELECT codigo_unico FROM RECLAMO');
  return rows.map((fila) => fila.codigo_unico);
}

/**
 * Inserta un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{codigo: string, clienteId: number, canalId: number, numeroPedido: string|null, descripcion: string, estado: string, fechaRegistro: Date, fechaLimite: Date, reclamoAsociadoId?: number|null}} reclamo Datos del reclamo.
 * @returns {Promise<object>} Reclamo insertado.
 */
async function insertComplaint(db, {
  codigo,
  clienteId,
  canalId,
  numeroPedido,
  descripcion,
  estado,
  fechaRegistro,
  fechaLimite,
  reclamoAsociadoId = null,
}) {
  const { rows } = await db.query(
    `INSERT INTO RECLAMO
       (codigo_unico, cliente_id, canal_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite, reclamo_asociado_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id, codigo_unico, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite, reclamo_asociado_id`,
    [
      codigo,
      clienteId,
      canalId,
      numeroPedido,
      descripcion,
      estado,
      fechaRegistro,
      fechaLimite,
      reclamoAsociadoId,
    ],
  );
  return rows[0];
}

/**
 * Busca el reclamo más reciente del mismo cliente y número de pedido dentro
 * de la ventana indicada, que es el candidato a ser asociado al reclamo nuevo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{clienteId: number, numeroPedido: string, desde: Date, hasta: Date}} criteria Datos de búsqueda.
 * @returns {Promise<object|null>} Reclamo previo encontrado o null.
 */
async function findRecentComplaintByOrder(db, { clienteId, numeroPedido, desde, hasta }) {
  const { rows } = await db.query(
    `SELECT id, codigo_unico, numero_pedido, fecha_registro
       FROM RECLAMO
      WHERE cliente_id = $1
        AND LOWER(numero_pedido) = LOWER($2)
        AND fecha_registro >= $3
        AND fecha_registro <= $4
      ORDER BY fecha_registro DESC, id DESC
      LIMIT 1`,
    [clienteId, numeroPedido, desde, hasta],
  );
  return rows[0] || null;
}

/**
 * Actualiza el estado actual de un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{id: number, estado: string, fechaCierre: Date|null, asignadoA: number|null}} cambios Datos del cambio.
 * @returns {Promise<void>} Promise resuelta al completar la actualización.
 */
async function updateComplaintState(db, { id, estado, fechaCierre, asignadoA = null }) {
  await db.query(
    `UPDATE RECLAMO
        SET estado_actual = $2,
            fecha_cierre = $3,
            ejecutivo_id = COALESCE($4, ejecutivo_id)
      WHERE id = $1`,
    [id, estado, fechaCierre, asignadoA],
  );
}

/**
 * Registra una entrada de auditoría en `HISTORIAL_ESTADO`.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{reclamoId: number, usuarioId: number|null, estadoAnterior: string|null, estadoNuevo: string, justificacion: string|null, fechaHora: Date}} entrada Datos de la bitácora.
 * @returns {Promise<void>} Promise resuelta al guardar la entrada.
 */
async function insertStateHistory(db, {
  reclamoId,
  usuarioId,
  estadoAnterior,
  estadoNuevo,
  justificacion,
  fechaHora,
}) {
  await db.query(
    `INSERT INTO HISTORIAL_ESTADO
       (reclamo_id, usuario_id, estado_anterior, estado_nuevo, justificacion, fecha_hora)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [reclamoId, usuarioId, estadoAnterior, estadoNuevo, justificacion, fechaHora],
  );
}

/**
 * Devuelve el historial de estados de un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<object[]>} Entradas de auditoría ordenadas por fecha.
 */
async function listStateHistory(db, reclamoId) {
  const { rows } = await db.query(
    `SELECT h.id, h.estado_anterior, h.estado_nuevo, h.justificacion, h.fecha_hora,
            h.usuario_id, u.nombre_completo AS usuario_nombre
       FROM HISTORIAL_ESTADO h
       LEFT JOIN USUARIO u ON u.id = h.usuario_id
      WHERE h.reclamo_id = $1
      ORDER BY h.fecha_hora ASC, h.id ASC`,
    [reclamoId],
  );
  return rows;
}

/**
 * Registra una respuesta formal enviada al cliente.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{reclamoId: number, usuarioId: number, texto: string, fechaEnvio: Date}} respuesta Datos de la respuesta.
 * @returns {Promise<object>} Fila insertada en `RESPUESTA_RECLAMO`.
 */
async function insertResponse(db, { reclamoId, usuarioId, texto, fechaEnvio }) {
  const { rows } = await db.query(
    `INSERT INTO RESPUESTA_RECLAMO
       (reclamo_id, usuario_id, texto_respuesta, fecha_envio)
     VALUES ($1, $2, $3, $4)
     RETURNING id, reclamo_id, usuario_id, texto_respuesta, fecha_envio, correo_notificado`,
    [reclamoId, usuarioId, texto, fechaEnvio],
  );
  return rows[0];
}

/**
 * Registra el resultado de la entrega del correo de una respuesta formal.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{id: number, correoNotificado: boolean, fechaEnvio?: Date|null}} datos Resultado de la entrega.
 * @returns {Promise<void>} Promise resuelta al guardar el resultado.
 */
async function updateResponseNotification(db, { id, correoNotificado, fechaEnvio = null }) {
  await db.query(
    `UPDATE RESPUESTA_RECLAMO
        SET correo_notificado = $2,
            fecha_envio = COALESCE($3, fecha_envio)
      WHERE id = $1`,
    [id, correoNotificado, fechaEnvio],
  );
}

/**
 * Devuelve la respuesta formal más reciente de un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<object|null>} Respuesta más reciente o null si no hay ninguna.
 */
async function findLatestResponse(db, reclamoId) {
  const { rows } = await db.query(
    `SELECT id, reclamo_id, usuario_id, texto_respuesta, fecha_envio, correo_notificado
       FROM RESPUESTA_RECLAMO
      WHERE reclamo_id = $1
      ORDER BY fecha_envio DESC, id DESC
      LIMIT 1`,
    [reclamoId],
  );
  return rows[0] || null;
}

/**
 * Devuelve las respuestas formales de un reclamo, de la más antigua a la más reciente.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<object[]>} Respuestas registradas.
 */
async function listResponses(db, reclamoId) {
  const { rows } = await db.query(
    `SELECT rr.id, rr.texto_respuesta, rr.fecha_envio, rr.correo_notificado,
            u.nombre_completo AS usuario_nombre
       FROM RESPUESTA_RECLAMO rr
       JOIN USUARIO u ON u.id = rr.usuario_id
      WHERE rr.reclamo_id = $1
      ORDER BY rr.fecha_envio ASC, rr.id ASC`,
    [reclamoId],
  );
  return rows;
}

module.exports = {
  listComplaints,
  listOpenComplaints,
  findComplaintByCode,
  findClientByContacto,
  insertClient,
  findCanalByCodigo,
  listComplaintCodes,
  insertComplaint,
  findRecentComplaintByOrder,
  updateComplaintState,
  insertStateHistory,
  listStateHistory,
  insertResponse,
  listResponses,
  updateResponseNotification,
  findLatestResponse,
};
