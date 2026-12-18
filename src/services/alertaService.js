/**
 * Servicio de avisos de alerta de plazo.
 *
 * Convierte las alertas pendientes registradas en `ALERTA_PLAZO` en los
 * avisos destacados que ve el equipo de atención al abrir el panel: el
 * identificador del reclamo y las horas que faltan para el límite de 48
 * horas. Una alerta deja de estar pendiente cuando el agente la atiende.
 */

const { ErrorNoEncontrado } = require('../domain/errores');
const { LIMITE_HORAS_SLA, horasRestantes } = require('../domain/sla');
const {
  findAlertById,
  listPendingAlerts,
  markAlertAttended,
} = require('../repositories/alertaRepository');

/** Mensaje devuelto cuando la alerta ya fue atendida anteriormente. */
const MENSAJE_ALERTA_ATENDIDA = 'La alerta ya fue atendida y no está pendiente.';

/**
 * Construye los avisos destacados a partir de las alertas pendientes.
 * @param {object[]} alertas Alertas pendientes con los datos del reclamo.
 * @param {Date} ahora Momento actual de la aplicación.
 * @returns {object[]} Avisos con el código del reclamo y las horas restantes.
 */
function construirAvisos(alertas, ahora) {
  return alertas.map((alerta) => {
    const restantes = horasRestantes(alerta.fecha_limite, ahora);

    return {
      id: alerta.id,
      reclamo_id: alerta.reclamo_id,
      codigo_unico: alerta.codigo_unico,
      tipo_alerta: alerta.tipo_alerta,
      horas_transcurridas: Number(alerta.horas_transcurridas),
      horas_restantes: restantes,
      limite_horas_sla: LIMITE_HORAS_SLA,
      vencido: restantes < 0,
    };
  });
}

/**
 * Lista los avisos destacados de las alertas pendientes.
 * @param {{db: {query: Function}, clock: {now: Function}}} deps Dependencias de la aplicación.
 * @returns {Promise<object[]>} Avisos pendientes, de la más antigua a la más reciente.
 */
async function listarAvisosPendientes({ db, clock }) {
  const ahora = clock.now();
  const alertas = await listPendingAlerts(db);

  return construirAvisos(alertas, ahora);
}

/**
 * Marca una alerta de plazo como atendida.
 * @param {{db: {query: Function}, alertaId: number}} datos Datos de la operación.
 * @returns {Promise<object>} Alerta actualizada con `atendida` en true.
 * @throws {ErrorNoEncontrado} Cuando la alerta no existe o ya fue atendida.
 */
async function atenderAlerta({ db, alertaId }) {
  const alerta = await findAlertById(db, alertaId);

  if (!alerta) {
    throw new ErrorNoEncontrado('La alerta de plazo no existe.');
  }

  if (alerta.atendida) {
    throw new ErrorNoEncontrado(MENSAJE_ALERTA_ATENDIDA);
  }

  return markAlertAttended(db, alertaId);
}

module.exports = {
  MENSAJE_ALERTA_ATENDIDA,
  atenderAlerta,
  construirAvisos,
  listarAvisosPendientes,
};
