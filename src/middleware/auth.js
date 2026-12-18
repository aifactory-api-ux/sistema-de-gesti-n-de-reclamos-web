/**
 * Middleware de autenticación del panel interno.
 *
 * `requireAuth` valida el JWT de la cookie de sesión, resuelve el rol
 * del usuario leyendo la tabla `ROL` y renueva la caducidad de la
 * sesión (ventana móvil de inactividad). `requireRole` comprueba que
 * el rol autenticado esté entre los permitidos.
 */

const { config } = require('../config');
const { findUserById } = require('../repositories/usuarioRepository');
const { ErrorNoAutorizado, ErrorSinPermiso } = require('../domain/errores');
const {
  MENSAJE_SESION_INVALIDA,
  signSessionToken,
  verifySessionToken,
  setSessionCookie,
} = require('../services/authService');

/** Mensaje devuelto cuando la petición no incluye cookie de sesión. */
const MENSAJE_SIN_SESION = 'No hay una sesión activa. Inicia sesión nuevamente.';

/**
 * Responde con un error 401 a la petición, redirigiendo al formulario de
 * acceso cuando la navegación proviene de una página HTML.
 * @param {import('express').Request} req Petición entrante.
 * @param {import('express').Response} res Respuesta HTTP.
 * @param {Error} error Error de autenticación.
 */
function rejectUnauthorized(req, res, error) {
  if (req.path.startsWith('/api')) {
    res.status(error.status || 401).json({ error: error.message });
    return;
  }
  res.redirect(302, '/interno/login');
}

/**
 * Crea el middleware que exige una sesión válida.
 * @param {{db: {query: Function}, clock: {now: Function}}} deps Dependencias de la aplicación.
 * @returns {import('express').RequestHandler} Middleware de autenticación.
 */
function requireAuth({ db, clock }) {
  return async (req, res, next) => {
    const token = req.cookies ? req.cookies[config.sessionCookieName] : null;
    if (!token) {
      rejectUnauthorized(req, res, new ErrorNoAutorizado(MENSAJE_SIN_SESION));
      return;
    }

    let payload;
    try {
      payload = verifySessionToken(token, { clock });
    } catch (error) {
      rejectUnauthorized(req, res, error);
      return;
    }

    const usuario = await findUserById(db, Number(payload.sub));
    if (!usuario || !usuario.activo) {
      rejectUnauthorized(req, res, new ErrorNoAutorizado(MENSAJE_SESION_INVALIDA));
      return;
    }

    req.usuario = {
      id: usuario.id,
      nombre_completo: usuario.nombre_completo,
      correo_electronico: usuario.correo_electronico,
      rol: usuario.rol,
    };

    // Caducidad móvil: cada petición autenticada renueva la ventana de
    // inactividad de 30 minutos.
    setSessionCookie(res, signSessionToken(req.usuario, { clock }));
    next();
  };
}

/**
 * Crea el middleware que exige que el usuario tenga uno de los roles dados.
 * @param {...string} roles Roles autorizados.
 * @returns {import('express').RequestHandler} Middleware de control de acceso.
 */
function requireRole(...roles) {
  const permitidos = roles.flat();

  return (req, res, next) => {
    if (!req.usuario) {
      rejectUnauthorized(req, res, new ErrorNoAutorizado(MENSAJE_SIN_SESION));
      return;
    }

    if (!permitidos.includes(req.usuario.rol)) {
      next(
        new ErrorSinPermiso(
          `Tu rol (${req.usuario.rol}) no tiene permiso para esta acción.`,
        ),
      );
      return;
    }

    next();
  };
}

module.exports = { requireAuth, requireRole, MENSAJE_SIN_SESION };
