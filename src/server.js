/**
 * Punto de entrada de la aplicación web.
 *
 * Al arrancar se conecta a PostgreSQL, aplica el esquema del contrato y
 * recién entonces levanta el servidor HTTP, de modo que el contenedor nunca
 * acepte solicitudes antes de tener la base de datos lista.
 */

'use strict';

const cron = require('node-cron');

const { config } = require('./config');
const { createApp } = require('./app');
const { aplicarMigraciones } = require('./db/migrate');
const { createPool } = require('./db/pool');
const { crearMailerPorDefecto } = require('./services/mailerNodemailer');
const { escanear } = require('./services/slaScanner');

/** Expresión de programación del escáner de SLA: cada hora en punto. */
const EXPRESION_ESCANER_SLA = '0 * * * *';

/**
 * Prepara la base de datos, aplica el esquema y levanta el servidor HTTP.
 * @param {{puerto?: number, db?: {query: Function, close: Function}, mailer?: object|null}} [opciones] Ajustes de arranque.
 * @returns {Promise<{servidor: import('node:http').Server, db: {query: Function, close: Function}}>} Servidor en escucha.
 */
async function iniciar({ puerto = config.port, db = null, mailer = null } = {}) {
  const pool = db || createPool();

  // El esquema se aplica antes de aceptar solicitudes: así la aplicación
  // arranca siempre con las tablas y las siembras del contrato.
  await aplicarMigraciones(pool);

  const app = createApp({ db: pool, mailer });

  const servidor = await new Promise((resolve, reject) => {
    const instancia = app.listen(puerto);
    instancia.once('listening', () => resolve(instancia));
    instancia.once('error', reject);
  });

  return { servidor, db: pool };
}

/**
 * Arranca la aplicación y registra el apagado ordenado del proceso.
 * @returns {Promise<void>} Promise resuelta cuando el servidor queda listo.
 */
async function main() {
  const mailer = crearMailerPorDefecto(config);
  const { servidor, db } = await iniciar({ mailer });

  console.log(`Aplicación de gestión de reclamos escuchando en el puerto ${config.port}.`);

  // El escáner de SLA corre al arrancar y luego cada hora: así un reclamo
  // que cruza las 36 horas recibe su alerta preventiva aunque el proceso se
  // haya reiniciado durante la ventana.
  const ejecutarEscaneo = async () => {
    try {
      const alertas = await escanear(new Date(), {
        db,
        mailer,
        alertaEmail: config.alertEmail,
      });

      if (alertas.length > 0) {
        console.log(`Alertas de SLA generadas: ${alertas.length}.`);
      }
    } catch (error) {
      console.error('No fue posible escanear las alertas de SLA:', error.message);
    }
  };

  await ejecutarEscaneo();
  cron.schedule(EXPRESION_ESCANER_SLA, ejecutarEscaneo);

  const apagar = (senal) => {
    console.log(`Se recibió ${senal}; cerrando la aplicación.`);
    servidor.close(() => {
      db.close().finally(() => process.exit(0));
    });
  };

  process.on('SIGTERM', () => apagar('SIGTERM'));
  process.on('SIGINT', () => apagar('SIGINT'));
}

if (require.main === module) {
  main().catch((error) => {
    console.error('No fue posible iniciar la aplicación:', error.message);
    process.exit(1);
  });
}

module.exports = { EXPRESION_ESCANER_SLA, iniciar, main };
