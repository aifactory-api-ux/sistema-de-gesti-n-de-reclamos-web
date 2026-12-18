/**
 * Servicio de autenticación y gestión de sesiones del panel interno.
 *
 * El login verifica la contraseña contra el hash `bcrypt` almacenado en
 * `USUARIO.contrasena_hash` y emite un JWT que viaja en una cookie
 * `httpOnly`. El token lleva una caducidad móvil: cada petición
 * autenticada renueva la ventana de inactividad, de modo que la sesión
 * se cierra tras 30 minutos sin actividad.
 */

const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { config, obtenerSecretoSesion } = require('../config');
const { findUserByEmail } = require('../repositories/usuarioRepository');
const { ErrorNoAutorizado } = require('../domain/errores');

/** Mensaje devuelto cuando el correo o la contraseña no coinciden. */
const MENSAJE_CREDENCIALES_INVALIDAS = 'El correo o la contraseña son incorrectos.';

/** Mensaje devuelto cuando el usuario existe pero está inactivo. */
const MENSAJE_USUARIO_INACTIVO =
  'El usuario está inactivo. Contacta al administrador del sistema.';

/** Mensaje devuelto cuando no hay sesión o la sesión ya no es válida. */
const MENSAJE_SESION_INVALIDA = 'La sesión no es válida o expiró. Inicia sesión nuevamente.';

const SEGUNDOS_POR_MINUTO = 60;

/**
 * Autentica a un usuario del equipo interno.
 * @param {string} correo Correo electrónico del usuario.
 * @param {string} contrasena Contraseña en texto plano.
 * @param {{db: {query: Function}}} deps Adaptador de base de datos.
 * @returns {Promise<{id: number, nombre_completo: string, correo_electronico: string, rol: string}>} Datos del usuario autenticado.
 * @throws {ErrorNoAutorizado} Cuando las credenciales son incorrectas o el usuario está inactivo.
 */
async function autenticar(correo, contrasena, { db }) {
  const normalizado = typeof correo === 'string' ? correo.trim() : '';
  const usuario = await findUserByEmail(db, normalizado);

  if (!usuario) {
    throw new ErrorNoAutorizado(MENSAJE_CREDENCIALES_INVALIDAS);
  }

  const coincide = await bcrypt.compare(String(contrasena ?? ''), usuario.contrasena_hash);
  if (!coincide) {
    throw new ErrorNoAutorizado(MENSAJE_CREDENCIALES_INVALIDAS);
  }

  if (!usuario.activo) {
    throw new ErrorNoAutorizado(MENSAJE_USUARIO_INACTIVO);
  }

  return {
    id: usuario.id,
    nombre_completo: usuario.nombre_completo,
    correo_electronico: usuario.correo_electronico,
    rol: usuario.rol,
  };
}

/**
 * Firma el token de sesión de un usuario.
 * @param {{id: number, correo_electronico: string, rol: string}} usuario Usuario autenticado.
 * @param {{clock: {now: Function}, minutosValidez?: number}} deps Reloj y duración de la sesión.
 * @returns {string} Token JWT firmado.
 */
function signSessionToken(usuario, { clock, minutosValidez = config.sessionTimeoutMinutes }) {
  const emitidoEn = Math.floor(clock.now().getTime() / 1000);
  const expiraEn = emitidoEn + minutosValidez * SEGUNDOS_POR_MINUTO;

  return jwt.sign(
    {
      sub: String(usuario.id),
      correo: usuario.correo_electronico,
      rol: usuario.rol,
      iat: emitidoEn,
      exp: expiraEn,
    },
    obtenerSecretoSesion(),
  );
}

/**
 * Verifica el token de sesión y devuelve su contenido.
 * @param {string} token Token JWT de la cookie de sesión.
 * @param {{clock: {now: Function}}} deps Reloj de la aplicación.
 * @returns {{sub: string, correo: string, rol: string}} Contenido del token verificado.
 * @throws {ErrorNoAutorizado} Cuando el token es inválido o expiró.
 */
function verifySessionToken(token, { clock }) {
  const ahora = Math.floor(clock.now().getTime() / 1000);
  try {
    return jwt.verify(token, obtenerSecretoSesion(), { clockTimestamp: ahora });
  } catch (error) {
    throw new ErrorNoAutorizado(MENSAJE_SESION_INVALIDA);
  }
}

/**
 * Escribe la cookie de sesión en la respuesta.
 * @param {import('express').Response} res Respuesta HTTP.
 * @param {string} token Token JWT de sesión.
 * @param {{minutosValidez?: number}} [opciones] Duración de la sesión.
 */
function setSessionCookie(res, token, { minutosValidez = config.sessionTimeoutMinutes } = {}) {
  res.cookie(config.sessionCookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: minutosValidez * SEGUNDOS_POR_MINUTO * 1000,
    secure: process.env.NODE_ENV === 'production',
  });
}

/**
 * Elimina la cookie de sesión de la respuesta.
 * @param {import('express').Response} res Respuesta HTTP.
 */
function clearSessionCookie(res) {
  res.clearCookie(config.sessionCookieName, { httpOnly: true, sameSite: 'lax', path: '/' });
}

module.exports = {
  MENSAJE_CREDENCIALES_INVALIDAS,
  MENSAJE_USUARIO_INACTIVO,
  MENSAJE_SESION_INVALIDA,
  autenticar,
  signSessionToken,
  verifySessionToken,
  setSessionCookie,
  clearSessionCookie,
};
