/**
 * Rutas públicas de registro de reclamos.
 *
 * El formulario es anónimo: no requiere sesión y solo expone el alta de
 * reclamos. Cuando la validación falla, la respuesta vuelve a renderizar el
 * formulario con el mensaje específico de cada campo, de modo que el cliente
 * vea la causa exacta del rechazo sin perder lo que ya escribió.
 *
 * El registro público está protegido frente a envíos automatizados en masa:
 * cada origen tiene un límite de envíos por minuto y el cliente debe aceptar
 * explícitamente el aviso de protección de datos.
 */

const express = require('express');

const { config } = require('../config');
const { CAMPO_ACEPTACION, CANALES_VALIDOS, esAceptacionValida } = require('../domain/validacion');
const { ErrorLimiteAlcanzado } = require('../domain/errores');
const { crearLimitadorPorOrigen } = require('../middleware/rateLimit');
const { registrarReclamo } = require('../services/reclamoService');

/** Mensaje mostrado cuando el reclamo no se pudo registrar. */
const MENSAJE_ERROR_REGISTRO =
  'No fue posible registrar tu reclamo en este momento. Intenta nuevamente.';

/**
 * Devuelve el formulario vacío.
 * @returns {object} Datos iniciales del formulario.
 */
function datosVacios() {
  return {
    nombre: '',
    contacto: '',
    canal: '',
    descripcion: '',
    numero_pedido: '',
    [CAMPO_ACEPTACION]: '',
  };
}

/**
 * Normaliza los datos recibidos en el formulario.
 * @param {object} cuerpo Cuerpo de la petición.
 * @returns {object} Datos limpios del formulario.
 */
function leerDatos(cuerpo = {}) {
  const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');

  return {
    nombre: texto(cuerpo.nombre),
    contacto: texto(cuerpo.contacto),
    canal: texto(cuerpo.canal),
    descripcion: texto(cuerpo.descripcion),
    numero_pedido: texto(cuerpo.numero_pedido),
    [CAMPO_ACEPTACION]: esAceptacionValida(cuerpo[CAMPO_ACEPTACION]) ? 'on' : '',
  };
}

/**
 * Agrupa los errores de validación por campo, para mostrarlos junto al
 * control correspondiente.
 * @param {{campo: string, mensaje: string}[]} errores Errores de validación.
 * @returns {Record<string, string>} Mensaje por campo.
 */
function erroresPorCampo(errores = []) {
  const porCampo = {};

  for (const error of errores) {
    if (!porCampo[error.campo]) {
      porCampo[error.campo] = error.mensaje;
    }
  }

  return porCampo;
}

/**
 * Crea el enrutador público.
 * @param {{db: {query: Function}, clock: {now: Function}, limiteEnviosPublicos?: number}} deps Dependencias de la aplicación.
 * @returns {import('express').Router} Enrutador con las rutas públicas.
 */
function createPublicRouter({ db, clock, limiteEnviosPublicos }) {
  const router = express.Router();

  // Cada origen tiene su propia ventana de envíos: al superarla, la
  // petición se rechaza antes de tocar la base de datos.
  const limitePorOrigen = crearLimitadorPorOrigen({
    limite: limiteEnviosPublicos || config.limiteEnviosPublicos,
    ventanaMs: config.ventanaLimiteEnviosPublicosMs,
    clock,
  });

  router.get('/reclamos', (req, res) => {
    res.render('publico/formulario', {
      datos: datosVacios(),
      erroresPorCampo: {},
      errorGeneral: null,
      canales: CANALES_VALIDOS,
    });
  });

  router.post('/reclamos', limitePorOrigen, async (req, res) => {
    const datos = leerDatos(req.body);

    try {
      const reclamo = await registrarReclamo(datos, { db, clock });
      res.status(201).render('publico/confirmacion', { reclamo });
    } catch (error) {
      const esValidacion = error.status === 400 && Array.isArray(error.errores);

      if (esValidacion) {
        res.status(400).render('publico/formulario', {
          datos,
          erroresPorCampo: erroresPorCampo(error.errores),
          errorGeneral: 'Revisa los campos marcados: no pudimos registrar tu reclamo.',
          canales: CANALES_VALIDOS,
        });
        return;
      }

      console.error('Error al registrar el reclamo público:', error);
      res.status(500).render('publico/formulario', {
        datos,
        erroresPorCampo: {},
        errorGeneral: MENSAJE_ERROR_REGISTRO,
        canales: CANALES_VALIDOS,
      });
    }
  });

  // El límite de envíos se rechaza con su propio mensaje, para que el
  // cliente sepa que debe esperar y no que el reclamo falló por sus datos.
  router.use((error, req, res, next) => {
    if (!(error instanceof ErrorLimiteAlcanzado)) {
      next(error);
      return;
    }

    res.status(error.status).render('publico/formulario', {
      datos: leerDatos(req.body),
      erroresPorCampo: {},
      errorGeneral: error.message,
      canales: CANALES_VALIDOS,
    });
  });

  return router;
}

module.exports = { createPublicRouter, erroresPorCampo, leerDatos };
