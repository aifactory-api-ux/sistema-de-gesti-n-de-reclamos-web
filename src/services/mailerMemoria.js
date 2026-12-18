/**
 * Gestor de correo en memoria.
 *
 * Captura los mensajes enviados en el array `enviados` para que las
 * pruebas puedan verificar destinatario, asunto y cuerpo sin depender de
 * un servidor SMTP.
 */

const { Mailer, validarMensaje } = require('./mailer');

class MailerMemoria extends Mailer {
  constructor() {
    super();
    /** Mensajes enviados, en el orden de entrega. */
    this.enviados = [];
  }

  /**
   * Captura el mensaje en el registro en memoria.
   * @param {{to: string, subject: string, body: string}} mensaje Datos del mensaje.
   * @returns {Promise<{enviado: boolean, mensajeId: string}>} Resultado del envío.
   * @throws {ErrorValidacion} Cuando el mensaje está incompleto.
   */
  async send({ to, subject, body } = {}) {
    const mensaje = validarMensaje({ to, subject, body });

    this.enviados.push({
      to: mensaje.to,
      subject: mensaje.subject,
      body: mensaje.body,
      fecha_envio: new Date(),
    });

    return { enviado: true, mensajeId: `memoria-${this.enviados.length}` };
  }

  /**
   * Devuelve los mensajes capturados.
   * @returns {object[]} Copia de los mensajes enviados.
   */
  obtenerEnviados() {
    return [...this.enviados];
  }

  /**
   * Vacía el registro de mensajes enviados.
   * @returns {void} Sin retorno.
   */
  limpiar() {
    this.enviados.length = 0;
  }
}

module.exports = { MailerMemoria };
