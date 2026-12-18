/**
 * Limitador de peticiones por origen.
 *
 * Protege las rutas públicas frente a envíos automatizados en masa: cada
 * origen (dirección IP de quien envía la petición) puede realizar como
 * máximo `limite` peticiones dentro de la ventana de tiempo. Al superar el
 * límite, la petición se rechaza con un error 429 y con un mensaje
 * explícito, y el recurso protegido no llega a ejecutarse.
 *
 * El contador vive en memoria del proceso: con el volumen del prototipo
 * (≈50 reclamos al día) no hace falta un almacén externo, y el reinicio del
 * proceso reinicia también las ventanas de conteo.
 */

const { ErrorLimiteAlcanzado } = require('../domain/errores');

/** Ventana de conteo por defecto: un minuto. */
const VENTANA_POR_DEFECTO_MS = 60 * 1000;

/**
 * Obtiene el origen de la petición, que se usa como clave del contador.
 * @param {import('express').Request} req Petición entrante.
 * @returns {string} Identificador del origen.
 */
function obtenerOrigen(req) {
  return req.ip || (req.socket && req.socket.remoteAddress) || 'desconocido';
}

/**
 * Crea el middleware que limita las peticiones por origen.
 * @param {{limite: number, ventanaMs?: number, clock?: {now: Function}}} opciones Configuración del limitador.
 * @returns {import('express').RequestHandler} Middleware de control de tráfico.
 */
function crearLimitadorPorOrigen({ limite, ventanaMs = VENTANA_POR_DEFECTO_MS, clock = { now: () => new Date() } }) {
  /** Contadores por origen: instante de inicio de la ventana y envios realizados. */
  const ventanas = new Map();

  /**
   * Elimina las ventanas vencidas para que el mapa no crezca sin control.
   * @param {number} ahora Momento actual en milisegundos.
   * @returns {void} Sin retorno.
   */
  function limpiarVencidas(ahora) {
    for (const [clave, ventana] of ventanas) {
      if (ahora - ventana.inicio >= ventanaMs) {
        ventanas.delete(clave);
      }
    }
  }

  return function limitarPorOrigen(req, res, next) {
    const ahora = clock.now().getTime();
    const clave = obtenerOrigen(req);
    const ventana = ventanas.get(clave);

    if (!ventana || ahora - ventana.inicio >= ventanaMs) {
      ventanas.set(clave, { inicio: ahora, envios: 1 });
      limpiarVencidas(ahora);
      next();
      return;
    }

    if (ventana.envios >= limite) {
      next(new ErrorLimiteAlcanzado());
      return;
    }

    ventana.envios += 1;
    next();
  };
}

module.exports = { VENTANA_POR_DEFECTO_MS, crearLimitadorPorOrigen, obtenerOrigen };
