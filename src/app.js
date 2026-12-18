/**
 * Fábrica de la aplicación Express.
 *
 * Todas las dependencias externas (base de datos, reloj y gestor de
 * correo) se inyectan, de modo que las pruebas puedan ejecutarlas
 * contra una base en memoria y un reloj fijo.
 */

const path = require('node:path');

const express = require('express');
const cookieParser = require('cookie-parser');

const { obtenerSecretoSesion, config } = require('./config');
const { createAuthRouter } = require('./routes/auth');
const { createComplaintsRouter } = require('./routes/reclamos');
const { createPublicRouter } = require('./routes/publico');
const { createReportesRouter } = require('./routes/reportes');
const { formatHours } = require('./utils/formato');
const { crearMailerPorDefecto } = require('./services/mailerNodemailer');

/**
 * Traduce una violación de restricción de PostgreSQL al error HTTP
 * documentado, para que nunca se responda con un 500 por un dato
 * duplicado o una referencia inexistente.
 * @param {Error & {code?: string}} error Error capturado.
 * @returns {{status: number, mensaje: string}|null} Respuesta HTTP a usar o null si no aplica.
 */
function mapDatabaseError(error) {
  const porCodigo = {
    '23505': { status: 409, mensaje: 'Ya existe un registro con esos mismos datos.' },
    '23503': { status: 400, mensaje: 'La operación referencia datos que no existen.' },
    '23502': { status: 400, mensaje: 'Faltan datos obligatorios para completar la operación.' },
    '23514': { status: 400, mensaje: 'Los datos no cumplen las reglas de la base de datos.' },
    '22P02': { status: 400, mensaje: 'Alguno de los datos enviados tiene un formato inválido.' },
  };

  return error && porCodigo[error.code] ? porCodigo[error.code] : null;
}

/**
 * Crea la instancia de la aplicación.
 * @param {{db: {query: Function}, clock?: {now: Function}, mailer?: object, limiteEnviosPublicos?: number}} deps Dependencias inyectadas.
 * @returns {import('express').Express} Aplicación configurada.
 */
function createApp({ db, clock = { now: () => new Date() }, mailer = null, limiteEnviosPublicos }) {
  // Falla de forma explícita al arrancar si no hay secreto de sesión.
  obtenerSecretoSesion();

  // Sin gestor de correo inyectado se usa el transporte SMTP configurado
  // en el ambiente (Amazon SES en el hosting, servidor de desarrollo en el
  // contenedor).
  const gestorCorreo = mailer || crearMailerPorDefecto(config);

  const app = express();

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use('/css', express.static(path.join(__dirname, 'public', 'css')));

  app.locals.db = db;
  app.locals.clock = clock;
  app.locals.mailer = gestorCorreo;
  app.locals.formatHours = formatHours;

  app.get('/salud', (req, res) => {
    res.status(200).json({ estado: 'ok', hora: clock.now().toISOString() });
  });

  app.use(createPublicRouter({ db, clock, limiteEnviosPublicos }));
  app.use(createAuthRouter({ db, clock }));
  app.use(createComplaintsRouter({ db, clock, mailer: gestorCorreo }));
  app.use(createReportesRouter({ db, clock }));

  app.use((req, res) => {
    res.status(404).json({ error: 'El recurso solicitado no existe.' });
  });

  // eslint-disable-next-line no-unused-vars -- Express identifica el manejador de errores por sus cuatro argumentos.
  app.use((error, req, res, next) => {
    const errorBaseDatos = mapDatabaseError(error);
    const status = errorBaseDatos ? errorBaseDatos.status : error.status || 500;
    const mensaje = errorBaseDatos ? errorBaseDatos.mensaje : error.message;

    if (status >= 500) {
      console.error('Error no controlado en la aplicación:', error);
    }

    if (req.path.startsWith('/api')) {
      res.status(status).json({ error: mensaje, codigo: error.codigo || 'ERROR' });
      return;
    }

    res.status(status).render('interno/error', {
      estado: status,
      mensaje: status >= 500 ? 'Ocurrió un error inesperado. Intenta nuevamente.' : mensaje,
    });
  });

  return app;
}

module.exports = { createApp, mapDatabaseError };
