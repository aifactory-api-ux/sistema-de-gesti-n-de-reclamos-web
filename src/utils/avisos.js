/**
 * Avisos internos pendientes.
 *
 * Cuando una operación del panel falla (por ejemplo, si el correo al cliente
 * no se pudo entregar) el mensaje concreto se guarda en una cookie de vida
 * corta y se muestra en la bandeja, de modo que el equipo de atención no
 * pierda el motivo del fallo al cambiar de pantalla.
 */

/** Nombre de la cookie que transporta el aviso pendiente. */
const COOKIE_AVISO = 'aviso_interno';

/** Vigencia del aviso pendiente: cinco minutos. */
const VIGENCIA_AVISO_MS = 5 * 60 * 1000;

/**
 * Guarda un aviso para mostrarlo en la próxima pantalla del panel.
 * @param {import('express').Response} res Respuesta HTTP.
 * @param {string} mensaje Mensaje a mostrar.
 * @returns {void} Sin retorno.
 */
function guardarAviso(res, mensaje) {
  if (!mensaje) {
    return;
  }

  res.cookie(COOKIE_AVISO, mensaje, {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: VIGENCIA_AVISO_MS,
  });
}

/**
 * Lee y consume el aviso pendiente.
 * @param {import('express').Request} req Petición entrante.
 * @param {import('express').Response} res Respuesta HTTP.
 * @returns {string|null} Mensaje pendiente o null si no hay ninguno.
 */
function leerAviso(req, res) {
  const mensaje = req.cookies ? req.cookies[COOKIE_AVISO] : null;

  if (mensaje) {
    res.clearCookie(COOKIE_AVISO);
  }

  return mensaje || null;
}

module.exports = { COOKIE_AVISO, VIGENCIA_AVISO_MS, guardarAviso, leerAviso };
