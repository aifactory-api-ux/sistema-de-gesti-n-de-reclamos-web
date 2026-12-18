/**
 * Servicio de notificación al cliente.
 *
 * Concentra dos decisiones que el resto de la aplicación no debe repetir:
 *   - si corresponde notificar al cliente (solo ante un cambio de estado o
 *     ante una respuesta formal nueva) y
 *   - qué dice el mensaje (código único, descripción enviada, texto de la
 *     respuesta del agente y estado final).
 *
 * El envío se apoya en la interfaz `Mailer`, de modo que el proveedor
 * concreto (SMTP de desarrollo, Amazon SES o el capturador en memoria de las
 * pruebas) sea un detalle de configuración. El resultado del envío queda
 * registrado en `RESPUESTA_RECLAMO.correo_notificado` y en el registro de
 * entregas del proceso.
 */

const { ESTADOS } = require('../domain/estados');
const { updateResponseNotification } = require('../repositories/reclamoRepository');

/** Motivos por los que se puede notificar al cliente. */
const MOTIVOS = {
  /** El reclamo pasó a `Respondido` por un cambio de estado. */
  CAMBIO_ESTADO_RESPONDIDO: 'cambio_estado_respondido',
  /** Se registró una respuesta formal nueva. */
  RESPUESTA_FORMAL: 'respuesta_formal',
  /** Consulta de un reclamo. */
  LECTURA: 'lectura',
  /** Listado de la bandeja interna. */
  LISTADO: 'listado',
  /** Exportación del reporte gerencial. */
  EXPORTACION: 'exportacion',
  /** Cambio de estado interno que no entrega respuesta al cliente. */
  CAMBIO_ESTADO_INTERNO: 'cambio_estado_interno',
  /** Comentario interno del equipo de atención. */
  COMENTARIO_INTERNO: 'comentario_interno',
};

/** Motivos que sí generan un correo para el cliente. */
const MOTIVOS_NOTIFICABLES = [MOTIVOS.CAMBIO_ESTADO_RESPONDIDO, MOTIVOS.RESPUESTA_FORMAL];

/** Texto de la respuesta cuando el reclamo se responde sin respuesta formal. */
const RESPUESTA_POR_DEFECTO =
  'Tu reclamo fue revisado por nuestro equipo de atención y ya se encuentra en proceso de resolución.';

/** Estado del registro de entrega cuando el correo fue aceptado. */
const ESTADO_ENTREGA_ENVIADA = 'enviado';

/** Estado del registro de entrega cuando el correo no pudo entregarse. */
const ESTADO_ENTREGA_FALLIDA = 'fallido';

/** Registro de entregas del proceso, con el detalle de cada intento. */
const registroEntregas = [];

/**
 * Indica si el motivo de la operación requiere notificar al cliente.
 * @param {string} motivo Motivo de la operación.
 * @returns {boolean} True si corresponde enviar el correo al cliente.
 */
function debeEnviarNotificacion(motivo) {
  return MOTIVOS_NOTIFICABLES.includes(motivo);
}

/**
 * Extrae el texto de la respuesta, aceptando las dos formas en que llega.
 * @param {object|null} respuesta Respuesta formal registrada.
 * @returns {string} Texto de la respuesta del agente.
 */
function textoDeRespuesta(respuesta) {
  if (!respuesta) {
    return '';
  }
  if (typeof respuesta.texto_respuesta === 'string' && respuesta.texto_respuesta.trim()) {
    return respuesta.texto_respuesta.trim();
  }
  if (typeof respuesta.texto === 'string' && respuesta.texto.trim()) {
    return respuesta.texto.trim();
  }
  return '';
}

/**
 * Construye el mensaje que se envía al cliente.
 *
 * El cuerpo incluye el código único del reclamo, la descripción enviada por
 * el cliente, el texto de la respuesta del agente y el estado final.
 * @param {object} reclamo Reclamo notificado.
 * @param {object|null} respuesta Respuesta formal asociada.
 * @returns {{to: string, subject: string, body: string}} Mensaje para el gestor de correo.
 */
function construirMensajeRespuesta(reclamo, respuesta) {
  const codigo = reclamo.codigo_unico;
  const estado = reclamo.estado_actual;
  const texto = textoDeRespuesta(respuesta) || RESPUESTA_POR_DEFECTO;

  const body = [
    `Hola, hemos revisado su reclamo ${codigo}.`,
    '',
    'Descripción que enviaste:',
    String(reclamo.descripcion || '').trim(),
    '',
    'Nuestra respuesta:',
    texto,
    '',
    `Estado actual del reclamo: ${estado}`,
    '',
    'Gracias por preferirnos.',
  ].join('\n');

  return {
    to: String(reclamo.dato_contacto || '').trim(),
    subject: `Reclamo ${codigo} respondido`,
    body,
  };
}

/**
 * Añade una entrada al registro de entregas del proceso.
 * @param {object} entrega Datos de la entrega.
 * @returns {object} Entrada registrada.
 */
function registrarEntrega(entrega) {
  registroEntregas.push(entrega);
  return entrega;
}

/**
 * Devuelve las entregas registradas en el proceso.
 * @returns {object[]} Copia del registro de entregas.
 */
function obtenerRegistroEntregas() {
  return [...registroEntregas];
}

/**
 * Vacía el registro de entregas del proceso.
 * @returns {void} Sin retorno.
 */
function limpiarRegistroEntregas() {
  registroEntregas.length = 0;
}

/**
 * Envía la notificación al cliente y registra el resultado de la entrega.
 *
 * Un fallo del gestor de correo no revierte el reclamo ni la respuesta
 * formal: se registra como entrega fallida y se devuelve un mensaje
 * específico para que el equipo de atención lo vea y pueda reintentar.
 * @param {{db?: {query: Function}, mailer?: object, clock?: {now: Function}, reclamo: object, respuesta?: object|null, motivo: string}} datos Datos de la notificación.
 * @returns {Promise<{enviado: boolean, estado: string, detalle: string|null, mensaje: string, fecha_envio: Date, reclamo_id: number, respuesta_id: number|null}>} Resultado de la entrega.
 */
async function enviarNotificacionRespuesta({ db, mailer, clock, reclamo, respuesta, motivo }) {
  const fechaEnvio = clock ? clock.now() : new Date();

  if (!debeEnviarNotificacion(motivo)) {
    return {
      enviado: false,
      estado: 'no aplica',
      detalle: null,
      mensaje: 'Esta operación no genera notificación para el cliente.',
      fecha_envio: fechaEnvio,
      reclamo_id: reclamo.id,
      respuesta_id: respuesta ? respuesta.id : null,
    };
  }

  const mensaje = construirMensajeRespuesta(reclamo, respuesta);

  try {
    if (!mailer) {
      throw new Error('no hay un gestor de correo configurado en la aplicación');
    }

    await mailer.send(mensaje);

    if (db && respuesta && respuesta.id) {
      await updateResponseNotification(db, {
        id: respuesta.id,
        correoNotificado: true,
        fechaEnvio,
      });
    }

    return registrarEntrega({
      reclamo_id: reclamo.id,
      respuesta_id: respuesta ? respuesta.id : null,
      estado: ESTADO_ENTREGA_ENVIADA,
      detalle: null,
      fecha_envio: fechaEnvio,
      mensaje: `Correo de respuesta enviado a ${mensaje.to}.`,
      enviado: true,
    });
  } catch (error) {
    if (db && respuesta && respuesta.id) {
      await updateResponseNotification(db, {
        id: respuesta.id,
        correoNotificado: false,
        fechaEnvio: null,
      });
    }

    const detalle = `No fue posible enviar el correo al cliente: ${error.message}`;

    return registrarEntrega({
      reclamo_id: reclamo.id,
      respuesta_id: respuesta ? respuesta.id : null,
      estado: ESTADO_ENTREGA_FALLIDA,
      detalle,
      fecha_envio: fechaEnvio,
      mensaje: detalle,
      enviado: false,
    });
  }
}

module.exports = {
  ESTADO_ENTREGA_ENVIADA,
  ESTADO_ENTREGA_FALLIDA,
  MOTIVOS,
  MOTIVOS_NOTIFICABLES,
  RESPUESTA_POR_DEFECTO,
  construirMensajeRespuesta,
  debeEnviarNotificacion,
  enviarNotificacionRespuesta,
  obtenerRegistroEntregas,
  limpiarRegistroEntregas,
  textoDeRespuesta,
};
