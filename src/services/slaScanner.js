/**
 * Escáner de SLA.
 *
 * Revisa los reclamos que siguen abiertos (`Nuevo` o `En revisión`) y
 * genera la alerta preventiva cuando ya se cumplieron las 36 horas de
 * Registro. Cada alerta queda persistida en `ALERTA_PLAZO` con las horas
 * transcurridas, el tipo de alerta y la fecha de generación, y se notifica
 * por correo al equipo interno.
 *
 * El escáner es idempotente: un reclamo que ya tiene una alerta registrada
 * no genera otra, de modo que las ejecuciones periódicas no dupliquen
 * avisos.
 */

const {
  calcularFechaLimite,
  generarAlerta,
  horasRestantes,
  horasTranscurridas,
} = require('../domain/sla');
const {
  insertAlert,
  listAlertsByReclamo,
} = require('../repositories/alertaRepository');
const { listOpenComplaints } = require('../repositories/reclamoRepository');

/**
 * Construye el correo interno con la alerta preventiva.
 * @param {object} reclamo Reclamo en estado abierto.
 * @param {{horas_transcurridas: number, tipo_alerta: string}} alerta Datos de la alerta.
 * @param {number} horasRestantesParaLimite Horas que faltan para el límite de 48 horas.
 * @param {string} destinatario Dirección interna que recibe la alerta.
 * @returns {{to: string, subject: string, body: string}} Mensaje para el gestor de correo.
 */
function construirMensajeAlerta(reclamo, alerta, horasRestantesParaLimite, destinatario) {
  const codigo = reclamo.codigo_unico;

  const body = [
    `Alerta preventiva de SLA para el reclamo ${codigo}.`,
    '',
    `Horas transcurridas desde el registro: ${alerta.horas_transcurridas}.`,
    `Tipo de alerta: ${alerta.tipo_alerta}.`,
    `Horas restantes para el límite de 48 horas: ${horasRestantesParaLimite}.`,
    '',
    'El reclamo sigue abierto y requiere atención del equipo de atención.',
  ].join('\n');

  return {
    to: destinatario,
    subject: `Alerta de plazo: reclamo ${codigo}`,
    body,
  };
}

/**
 * Envía el correo interno de la alerta sin impedir el resto del escaneo
 * cuando el gestor de correo falla.
 * @param {{mailer?: object|null, alertaEmail?: string|null, reclamo: object, alerta: object, fechaLimite: Date, momento: Date}} datos Datos de la notificación.
 * @returns {Promise<{enviado: boolean, omitida: boolean, detalle: string|null}>} Resultado del envío.
 */
async function notificarAlertaInterna({ mailer, alertaEmail, reclamo, alerta, fechaLimite, momento }) {
  if (!mailer || !alertaEmail) {
    return { enviado: false, omitida: true, detalle: null };
  }

  const mensaje = construirMensajeAlerta(
    reclamo,
    alerta,
    horasRestantes(fechaLimite, momento),
    alertaEmail,
  );

  try {
    await mailer.send(mensaje);
    return { enviado: true, omitida: false, detalle: null };
  } catch (error) {
    return { enviado: false, omitida: false, detalle: error.message };
  }
}

/**
 * Escanea los reclamos abiertos y genera las alertas preventivas que
 * correspondan.
 * @param {Date|string} [now] Momento de referencia del escaneo.
 * @param {{db: {query: Function}, mailer?: object|null, alertaEmail?: string|null}} deps Dependencias del escáner.
 * @returns {Promise<object[]>} Alertas generadas en esta ejecución.
 */
async function escanear(now, { db, mailer = null, alertaEmail = null } = {}) {
  const momento = now ? new Date(now) : new Date();
  const reclamos = await listOpenComplaints(db);
  const generadas = [];

  for (const reclamo of reclamos) {
    const horas = horasTranscurridas(reclamo.fecha_registro, momento, reclamo.estado_actual);
    const alerta = generarAlerta(horas);

    if (!alerta) {
      continue;
    }

    // Un reclamo genera una sola alerta: las ejecuciones posteriores del
    // escáner no deben duplicar el aviso.
    const existentes = await listAlertsByReclamo(db, reclamo.id);

    if (existentes.length > 0) {
      continue;
    }

    const fila = await insertAlert(db, {
      reclamoId: reclamo.id,
      horasTranscurridas: alerta.horas_transcurridas,
      tipoAlerta: alerta.tipo_alerta,
      fechaGeneracion: momento,
    });

    const fechaLimite = reclamo.fecha_limite
      ? new Date(reclamo.fecha_limite)
      : calcularFechaLimite(reclamo.fecha_registro);

    const notificacion = await notificarAlertaInterna({
      mailer,
      alertaEmail,
      reclamo,
      alerta,
      fechaLimite,
      momento,
    });

    if (notificacion.detalle) {
      console.error(
        `No fue posible notificar la alerta del reclamo ${reclamo.codigo_unico}: ${notificacion.detalle}`,
      );
    }
    generadas.push({ ...fila, notificacion });
  }

  return generadas;
}

module.exports = {
  construirMensajeAlerta,
  escanear,
  notificarAlertaInterna,
};
