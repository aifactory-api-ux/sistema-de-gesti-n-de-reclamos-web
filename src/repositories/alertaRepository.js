/**
 * Repositorio de alertas de plazo.
 *
 * Gestiona la tabla `ALERTA_PLAZO`, donde queda registrada cada alerta
 * preventiva emitida por el escáner de SLA junto con las horas transcurridas,
 * el tipo de alerta y la fecha de generación.
 */

/**
 * Inserta una alerta de plazo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{reclamoId: number, horasTranscurridas: number, tipoAlerta: string, fechaGeneracion: Date}} alerta Datos de la alerta.
 * @returns {Promise<object>} Fila insertada en `ALERTA_PLAZO`.
 */
async function insertAlert(db, { reclamoId, horasTranscurridas, tipoAlerta, fechaGeneracion }) {
  const { rows } = await db.query(
    `INSERT INTO ALERTA_PLAZO
       (reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion)
     VALUES ($1, $2, $3, $4)
     RETURNING id, reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion, atendida`,
    [reclamoId, horasTranscurridas, tipoAlerta, fechaGeneracion],
  );
  return rows[0];
}

/**
 * Devuelve las alertas registradas para un reclamo.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<object[]>} Alertas del reclamo, de la más antigua a la más reciente.
 */
async function listAlertsByReclamo(db, reclamoId) {
  const { rows } = await db.query(
    `SELECT id, reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion, atendida
       FROM ALERTA_PLAZO
      WHERE reclamo_id = $1
      ORDER BY fecha_generacion ASC, id ASC`,
    [reclamoId],
  );
  return rows;
}

/**
 * Indica si un reclamo ya tiene alguna alerta registrada.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} reclamoId Identificador del reclamo.
 * @returns {Promise<boolean>} True cuando ya existe una alerta para el reclamo.
 */
async function existeAlertaParaReclamo(db, reclamoId) {
  const { rows } = await db.query('SELECT id FROM ALERTA_PLAZO WHERE reclamo_id = $1 LIMIT 1', [
    reclamoId,
  ]);
  return rows.length > 0;
}

/**
 * Devuelve las alertas pendientes de atender, con los datos del reclamo que
 * necesita el aviso destacado: código, fecha límite y estado actual.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @returns {Promise<object[]>} Alertas pendientes de la más antigua a la más reciente.
 */
async function listPendingAlerts(db) {
  const { rows } = await db.query(
    `SELECT a.id,
            a.reclamo_id,
            a.horas_transcurridas,
            a.tipo_alerta,
            a.fecha_generacion,
            r.codigo_unico,
            r.fecha_limite,
            r.estado_actual
       FROM ALERTA_PLAZO a
       JOIN RECLAMO r ON r.id = a.reclamo_id
      WHERE a.atendida = FALSE
      ORDER BY a.fecha_generacion ASC, a.id ASC`,
  );
  return rows;
}

/**
 * Marca una alerta como atendida.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} alertaId Identificador de la alerta.
 * @returns {Promise<object|null>} Alerta actualizada o null si no existe.
 */
async function markAlertAttended(db, alertaId) {
  const { rows } = await db.query(
    `UPDATE ALERTA_PLAZO
        SET atendida = TRUE
      WHERE id = $1
      RETURNING id, reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion, atendida`,
    [alertaId],
  );
  return rows[0] || null;
}

/**
 * Obtiene una alerta por su identificador.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} alertaId Identificador de la alerta.
 * @returns {Promise<object|null>} Alerta encontrada o null si no existe.
 */
async function findAlertById(db, alertaId) {
  const { rows } = await db.query(
    `SELECT id, reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion, atendida
       FROM ALERTA_PLAZO
      WHERE id = $1`,
    [alertaId],
  );
  return rows[0] || null;
}

module.exports = {
  insertAlert,
  listAlertsByReclamo,
  existeAlertaParaReclamo,
  listPendingAlerts,
  markAlertAttended,
  findAlertById,
};
