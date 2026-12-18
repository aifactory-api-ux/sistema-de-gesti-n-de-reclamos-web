/**
 * Rutas de autenticación del panel interno.
 *
 * `POST /api/auth/login` valida las credenciales y abre la sesión con
 * una cookie `httpOnly`; `POST /api/auth/logout` la elimina.
 */

const express = require('express');

const { ErrorValidacion } = require('../domain/errores');
const {
  autenticar,
  signSessionToken,
  setSessionCookie,
  clearSessionCookie,
} = require('../services/authService');

/**
 * Crea el enrutador de autenticación.
 * @param {{db: {query: Function}, clock: {now: Function}}} deps Dependencias de la aplicación.
 * @returns {import('express').Router} Enrutador con las rutas de sesión.
 */
function createAuthRouter({ db, clock }) {
  const router = express.Router();

  router.get('/interno/login', (req, res) => {
    res.render('interno/login', { error: null, correo: '' });
  });

  router.post('/api/auth/login', async (req, res, next) => {
    const { correo, contrasena } = req.body || {};

    if (!correo || !contrasena) {
      next(
        new ErrorValidacion('El correo y la contraseña son obligatorios.', {
          errores: [
            ...(correo ? [] : [{ campo: 'correo', mensaje: 'El correo es obligatorio.' }]),
            ...(contrasena
              ? []
              : [{ campo: 'contrasena', mensaje: 'La contraseña es obligatoria.' }]),
          ],
        }),
      );
      return;
    }

    try {
      const usuario = await autenticar(correo, contrasena, { db });
      setSessionCookie(res, signSessionToken(usuario, { clock }));
      res.status(200).json({
        mensaje: 'Sesión iniciada correctamente.',
        usuario: {
          nombre_completo: usuario.nombre_completo,
          correo_electronico: usuario.correo_electronico,
          rol: usuario.rol,
        },
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/interno/login', async (req, res, next) => {
    const { correo, contrasena } = req.body || {};

    try {
      const usuario = await autenticar(correo, contrasena, { db });
      setSessionCookie(res, signSessionToken(usuario, { clock }));
      res.redirect(302, '/interno/reclamos');
    } catch (error) {
      if (error.status === 401) {
        res.status(401).render('interno/login', {
          error: error.message,
          correo: typeof correo === 'string' ? correo : '',
        });
        return;
      }
      next(error);
    }
  });

  router.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(res);
    res.status(200).json({ mensaje: 'Sesión cerrada correctamente.' });
  });

  return router;
}

module.exports = { createAuthRouter };
