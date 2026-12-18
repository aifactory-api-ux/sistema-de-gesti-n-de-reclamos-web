/**
 * Interfaz de envío de correo.
 *
 * La aplicación nunca depende de un proveedor concreto: Amazon SES en el
 * ambiente de hosting, el servidor SMTP de desarrollo en el contenedor y
 * el capturador en memoria en las pruebas. Todas las implementaciones
 * reciben un mensaje con la misma forma (`to`, `subject`, `body`) y
 * devuelven el resultado del envío.
 */

const { ErrorValidacion } = require('../domain/errores');

/**
 * Valida que el mensaje tenga los datos mínimos para entregarse.
 * @param {{to?: string, subject?: string, body?: string}} mensaje Mensaje a entregar.
 * @returns {{to: string, subject: string, body: string}} Mensaje normalizado.
 * @throws {ErrorValidacion} Cuando falta el destinatario, el asunto o el cuerpo.
 */
function validarMensaje({ to, subject, body } = {}) {
  const errores = [];

  if (typeof to !== 'string' || to.trim().length === 0) {
    errores.push({ campo: 'to', mensaje: 'El mensaje de correo no tiene destinatario.' });
  }
  if (typeof subject !== 'string' || subject.trim().length === 0) {
    errores.push({ campo: 'subject', mensaje: 'El mensaje de correo no tiene asunto.' });
  }
  if (typeof body !== 'string' || body.trim().length === 0) {
    errores.push({ campo: 'body', mensaje: 'El mensaje de correo no tiene cuerpo.' });
  }

  if (errores.length > 0) {
    throw new ErrorValidacion(errores[0].mensaje, { errores });
  }

  return { to: to.trim(), subject, body };
}

/**
 * Interfaz base del gestor de correo.
 *
 * Las implementaciones concretas sobrescriben `send`; la clase base deja
 * claro el contrato que debe cumplir cualquier gestor de correo.
 */
class Mailer {
  /**
   * Entrega un mensaje de correo.
   * @param {{to: string, subject: string, body: string}} mensaje Datos del mensaje.
   * @returns {Promise<{enviado: boolean, mensajeId?: string|null}>} Resultado del envío.
   * @throws {Error} Cuando la implementación no está definida.
   */
  // eslint-disable-next-line no-unused-vars -- La firma documenta el contrato de la interfaz.
  async send({ to, subject, body }) {
    throw new Error(
      'El gestor de correo debe implementar el método send({ to, subject, body }).',
    );
  }
}

module.exports = { Mailer, validarMensaje };
