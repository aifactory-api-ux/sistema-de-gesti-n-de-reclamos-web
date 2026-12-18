/**
 * Gestor de correo sobre SMTP.
 *
 * Es la implementación usada en el ambiente de ejecución: el servidor SMTP
 * de desarrollo del contenedor o Amazon SES en el hosting. El transporte se
 * puede inyectar para poder probar la clase sin abrir conexiones.
 */

const nodemailer = require('nodemailer');

const { Mailer, validarMensaje } = require('./mailer');

class MailerNodemailer extends Mailer {
  /**
   * @param {{host?: string, port?: number, user?: string, password?: string, from?: string, secure?: boolean, transport?: object}} [opciones] Datos de conexión y transporte.
   */
  constructor({
    host = 'localhost',
    port = 1025,
    user = '',
    password = '',
    from = '',
    secure = false,
    transport = null,
  } = {}) {
    super();

    this.from = from;
    this.transport =
      transport ||
      nodemailer.createTransport({
        host,
        port,
        secure,
        auth: user ? { user, pass: password } : undefined,
      });
  }

  /**
   * Entrega el mensaje a través del transporte SMTP.
   * @param {{to: string, subject: string, body: string}} mensaje Datos del mensaje.
   * @returns {Promise<{enviado: boolean, mensajeId: string|null}>} Resultado del envío.
   * @throws {ErrorValidacion} Cuando el mensaje está incompleto.
   */
  async send({ to, subject, body } = {}) {
    const mensaje = validarMensaje({ to, subject, body });

    const info = await this.transport.sendMail({
      from: this.from,
      to: mensaje.to,
      subject: mensaje.subject,
      text: mensaje.body,
    });

    return {
      enviado: true,
      mensajeId: info && info.messageId ? info.messageId : null,
    };
  }
}

/**
 * Crea el gestor de correo SMTP a partir de la configuración de la aplicación.
 * @param {{smtp: {host: string, port: number, user: string, password: string}, mailFrom: string}} configuracion Configuración vigente.
 * @returns {MailerNodemailer} Gestor listo para enviar mensajes.
 */
function crearMailerPorDefecto(configuracion) {
  const { smtp, mailFrom } = configuracion;

  return new MailerNodemailer({
    host: smtp.host,
    port: smtp.port,
    user: smtp.user,
    password: smtp.password,
    from: mailFrom,
  });
}

module.exports = { MailerNodemailer, crearMailerPorDefecto };
