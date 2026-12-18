/**
 * Configuración centralizada de la aplicación, leída desde variables de
 * entorno con valores por defecto razonables para el entorno local.
 */

/**
 * Lee una variable de entorno numérica.
 * @param {string|undefined} valor Valor crudo de la variable.
 * @param {number} porDefecto Valor a usar cuando la variable no es válida.
 * @returns {number} Valor numérico resuelto.
 */
function leerNumero(valor, porDefecto) {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : porDefecto;
}

/**
 * Lee una variable de entorno de texto.
 * @param {string|undefined} valor Valor crudo de la variable.
 * @param {string} porDefecto Valor a usar cuando la variable no está definida.
 * @returns {string} Texto resuelto.
 */
function leerTexto(valor, porDefecto) {
  return typeof valor === 'string' && valor.length > 0 ? valor : porDefecto;
}

const config = {
  port: leerNumero(process.env.PORT, 3000),
  databaseUrl: leerTexto(process.env.DATABASE_URL, ''),
  pg: {
    host: leerTexto(process.env.PGHOST, 'localhost'),
    port: leerNumero(process.env.PGPORT, 5432),
    database: leerTexto(process.env.PGDATABASE, 'gestion_reclamos'),
    user: leerTexto(process.env.PGUSER, 'reclamos'),
    password: leerTexto(process.env.PGPASSWORD, ''),
  },
  smtp: {
    host: leerTexto(process.env.SMTP_HOST, 'localhost'),
    port: leerNumero(process.env.SMTP_PORT, 1025),
    user: leerTexto(process.env.SMTP_USER, ''),
    password: leerTexto(process.env.SMTP_PASSWORD, ''),
  },
  mailFrom: leerTexto(process.env.MAIL_FROM, 'reclamos@tienda.local'),
  alertEmail: leerTexto(process.env.ALERT_EMAIL, 'soporte@tienda.local'),
  sessionTimeoutMinutes: leerNumero(process.env.SESSION_TIMEOUT_MINUTES, 30),
  /** Límite de envíos públicos por origen y por minuto. */
  limiteEnviosPublicos: leerNumero(process.env.LIMITE_ENVIOS_PUBLICOS, 10),
  /** Ventana en milisegundos en la que se cuenta el límite de envíos públicos. */
  ventanaLimiteEnviosPublicosMs: leerNumero(process.env.VENTANA_LIMITE_ENVIOS_PUBLICOS_MS, 60000),
  /** Nombre de la cookie que transporta el JWT de sesión. */
  sessionCookieName: 'sesion_reclamos',
};

// El secreto de sesión se lee en cada acceso para que el proceso pueda
// iniciarse solo cuando la variable de entorno está definida.
Object.defineProperty(config, 'sessionSecret', {
  enumerable: true,
  get: () => leerTexto(process.env.SESSION_SECRET, ''),
});

/**
 * Devuelve el secreto usado para firmar los JWT de sesión.
 * @returns {string} Secreto de sesión configurado.
 * @throws {Error} Cuando la variable de entorno SESSION_SECRET no está definida.
 */
function obtenerSecretoSesion() {
  const secreto = config.sessionSecret;
  if (!secreto) {
    throw new Error(
      'Falta la variable de entorno SESSION_SECRET, necesaria para firmar las sesiones del panel interno.',
    );
  }
  return secreto;
}

module.exports = { config, leerNumero, leerTexto, obtenerSecretoSesion };
