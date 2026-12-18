/**
 * Servicio de atención: cambios de estado y respuestas formales.
 *
 * Concentra las reglas de los movimientos del reclamo para que las rutas
 * JSON y las rutas HTML del panel interno apliquen exactamente el mismo
 * comportamiento: la máquina de estados, la bitácora de auditoría y el
 * registro de la respuesta formal.
 */

const { ESTADOS, esEstadoValido, esTransicionValida } = require('../domain/estados');
const { ErrorValidacion } = require('../domain/errores');
const { validarRespuesta } = require('../domain/validacion');
const {
  updateComplaintState,
  insertStateHistory,
  insertResponse,
  findLatestResponse,
} = require('../repositories/reclamoRepository');
const {
  MOTIVOS,
  enviarNotificacionRespuesta,
} = require('./notificationService');

/** Mensaje devuelto cuando se intenta responder un reclamo ya cerrado. */
const MENSAJE_RESPUESTA_CERRADO =
  'No se puede enviar una respuesta a un reclamo que ya está cerrado.';

/** Mensaje devuelto cuando se intenta responder un reclamo escalado. */
const MENSAJE_RESPUESTA_ESCALADO =
  'No se puede enviar una respuesta a un reclamo escalado: el caso ya fue escalado.';

/** Justificación registrada en la bitácora cuando la respuesta formal cierra el caso. */
const JUSTIFICACION_RESPUESTA = 'Respuesta formal enviada al cliente.';

/**
 * Cambia el estado de un reclamo y deja el movimiento auditado.
 * @param {{db: {query: Function}, clock: {now: Function}, mailer?: object, reclamo: object, estado: string, justificacion?: string, usuario: object}} datos Datos del cambio de estado.
 * @returns {Promise<{estadoAnterior: string, estadoNuevo: string, fechaHora: Date, notificacion: object}>} Datos del movimiento aplicado.
 * @throws {ErrorValidacion} Cuando el estado no es válido o la transición no está permitida.
 */
async function cambiarEstado({
  db,
  clock,
  mailer = null,
  reclamo,
  estado,
  justificacion,
  usuario,
}) {
  if (!estado || !esEstadoValido(estado)) {
    throw new ErrorValidacion('El estado solicitado no es válido.', {
      errores: [{ campo: 'estado', mensaje: 'El estado solicitado no es válido.' }],
    });
  }

  const estadoAnterior = reclamo.estado_actual;
  if (!esTransicionValida(estadoAnterior, estado)) {
    throw new ErrorValidacion(
      `La transición de "${estadoAnterior}" a "${estado}" no está permitida. Revisa las transiciones permitidas.`,
    );
  }

  const fechaHora = clock.now();
  const fechaCierre = estado === ESTADOS.CERRADO ? fechaHora : null;

  await updateComplaintState(db, { id: reclamo.id, estado, fechaCierre });
  await insertStateHistory(db, {
    reclamoId: reclamo.id,
    usuarioId: usuario.id,
    estadoAnterior,
    estadoNuevo: estado,
    justificacion: justificacion ? String(justificacion).trim() : null,
    fechaHora,
  });

  // Solo la llegada a `Respondido` notifica al cliente; el resto de los
  // cambios de estado son movimientos internos.
  const notificacion =
    estado === ESTADOS.RESPONDIDO
      ? await enviarNotificacionRespuesta({
          db,
          mailer,
          clock,
          reclamo: { ...reclamo, estado_actual: estado },
          respuesta: await respuestaParaNotificar(db, reclamo, justificacion),
          motivo: MOTIVOS.CAMBIO_ESTADO_RESPONDIDO,
        })
      : await enviarNotificacionRespuesta({
          db,
          mailer,
          clock,
          reclamo,
          motivo: MOTIVOS.CAMBIO_ESTADO_INTERNO,
        });

  return { estadoAnterior, estadoNuevo: estado, fechaHora, notificacion };
}

/**
 * Obtiene el texto que se enviará al cliente cuando el reclamo se responde.
 *
 * Prioriza la respuesta formal más reciente; si el reclamo pasa a
 * `Respondido` sin respuesta formal, se usa la justificación del cambio de
 * estado.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {object} reclamo Reclamo que se está respondiendo.
 * @param {string} [justificacion] Justificación del cambio de estado.
 * @returns {Promise<object|null>} Respuesta usada como texto del correo.
 */
async function respuestaParaNotificar(db, reclamo, justificacion) {
  const previa = await findLatestResponse(db, reclamo.id);

  if (previa) {
    return previa;
  }

  const texto = justificacion ? String(justificacion).trim() : '';

  return texto ? { texto_respuesta: texto } : null;
}

/**
 * Registra una respuesta formal y lleva el reclamo al estado `Respondido`.
 * @param {{db: {query: Function}, clock: {now: Function}, mailer?: object, reclamo: object, texto: string, usuario: object}} datos Datos de la respuesta.
 * @returns {Promise<{respuesta: object, fechaHora: Date, notificacion: object}>} Respuesta registrada y resultado de la notificación.
 * @throws {ErrorValidacion} Cuando el texto está vacío o el reclamo no admite respuestas.
 */
async function registrarRespuesta({ db, clock, mailer = null, reclamo, texto, usuario }) {
  const errores = validarRespuesta(texto);
  if (errores.length > 0) {
    throw new ErrorValidacion(errores[0].mensaje, { errores });
  }

  if (reclamo.estado_actual === ESTADOS.CERRADO) {
    throw new ErrorValidacion(MENSAJE_RESPUESTA_CERRADO);
  }

  if (reclamo.estado_actual === ESTADOS.ESCALADO) {
    throw new ErrorValidacion(MENSAJE_RESPUESTA_ESCALADO);
  }

  const fechaHora = clock.now();
  const respuesta = await insertResponse(db, {
    reclamoId: reclamo.id,
    usuarioId: usuario.id,
    texto: String(texto).trim(),
    fechaEnvio: fechaHora,
  });

  // La respuesta formal es la entrega del caso al cliente, por lo que el
  // reclamo pasa a `Respondido` y el movimiento queda auditado.
  if (reclamo.estado_actual !== ESTADOS.RESPONDIDO) {
    await updateComplaintState(db, {
      id: reclamo.id,
      estado: ESTADOS.RESPONDIDO,
      fechaCierre: null,
    });
    await insertStateHistory(db, {
      reclamoId: reclamo.id,
      usuarioId: usuario.id,
      estadoAnterior: reclamo.estado_actual,
      estadoNuevo: ESTADOS.RESPONDIDO,
      justificacion: JUSTIFICACION_RESPUESTA,
      fechaHora,
    });
  }

  // El cliente recibe el correo con la respuesta formal y el estado final.
  const notificacion = await enviarNotificacionRespuesta({
    db,
    mailer,
    clock,
    reclamo: { ...reclamo, estado_actual: ESTADOS.RESPONDIDO },
    respuesta,
    motivo: MOTIVOS.RESPUESTA_FORMAL,
  });

  respuesta.correo_notificado = notificacion.enviado;

  return { respuesta, fechaHora, notificacion };
}

module.exports = {
  JUSTIFICACION_RESPUESTA,
  MENSAJE_RESPUESTA_CERRADO,
  MENSAJE_RESPUESTA_ESCALADO,
  cambiarEstado,
  registrarRespuesta,
  respuestaParaNotificar,
};
