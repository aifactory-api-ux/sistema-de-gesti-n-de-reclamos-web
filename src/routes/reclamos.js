/**
 * Rutas internas de gestión de reclamos.
 *
 * Todas las respuestas que incluyen reclamos pasan por `sanitizeReclamo`,
 * de modo que el Gerente de Operaciones nunca reciba `dato_contacto` ni
 * `tipo_contacto` por JSON ni por las vistas HTML.
 *
 * Cada movimiento del reclamo (cambio de estado y respuesta formal) se
 * ejecuta en `src/services/atencionService.js`, de modo que las rutas JSON
 * y las rutas HTML del panel apliquen exactamente las mismas reglas.
 */

const express = require('express');

const { sanitizeReclamo } = require('../domain/sanitizacion');
const { ESTADOS, LISTA_ESTADOS, transicionesDesde } = require('../domain/estados');
const { ErrorNoEncontrado, ErrorValidacion } = require('../domain/errores');
const { requireAuth } = require('../middleware/auth');
const {
  listComplaints,
  findComplaintByCode,
  listStateHistory,
  listResponses,
} = require('../repositories/reclamoRepository');
const { cambiarEstado, registrarRespuesta } = require('../services/atencionService');
const { atenderAlerta, listarAvisosPendientes } = require('../services/alertaService');
const { enriquecerReclamo, enriquecerReclamos } = require('../services/bandejaService');
const { formatDateTime, formatHours } = require('../utils/formato');
const { guardarAviso, leerAviso } = require('../utils/avisos');

/**
 * Normaliza el orden solicitado en la bandeja.
 * @param {unknown} valor Valor recibido en la cadena de consulta.
 * @returns {string} `sla` para ordenar por urgencia o `fecha` por defecto.
 */
function normalizarOrden(valor) {
  return String(valor || '').toLowerCase() === 'sla' ? 'sla' : 'fecha';
}

/**
 * Convierte el identificador de la alerta recibido en la ruta.
 * @param {unknown} valor Valor recibido en la ruta.
 * @returns {number} Identificador numérico de la alerta.
 * @throws {ErrorValidacion} Cuando el identificador no es numérico.
 */
function parsearIdAlerta(valor) {
  const id = Number(valor);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ErrorValidacion('El identificador de la alerta no es válido.', {
      errores: [{ campo: 'id', mensaje: 'El identificador de la alerta no es válido.' }],
    });
  }
  return id;
}

/**
 * Traduce el resultado de la notificación al mensaje que ve el agente.
 * @param {string} accion Descripción de la operación realizada.
 * @param {object|null} notificacion Resultado de la notificación.
 * @returns {string} Mensaje para la respuesta.
 */
function mensajeOperacion(accion, notificacion) {
  if (!notificacion || notificacion.estado === 'no aplica') {
    return accion;
  }
  if (notificacion.enviado) {
    return `${accion} Se notificó al cliente por correo.`;
  }
  return `${accion} ${notificacion.detalle || notificacion.mensaje}`;
}

/**
 * Traduce el resultado de la notificación a los datos que ve el agente.
 * @param {object|null} notificacion Resultado de la notificación.
 * @returns {{enviada: boolean, estado: string, mensaje: string|null}|null} Datos de la notificación.
 */
function datosNotificacion(notificacion) {
  if (!notificacion) {
    return null;
  }

  return {
    enviada: notificacion.enviado,
    estado: notificacion.estado,
    mensaje:
      notificacion.enviado || notificacion.estado === 'no aplica'
        ? null
        : notificacion.detalle || notificacion.mensaje,
  };
}

/**
 * Crea el enrutador de reclamos del panel interno.
 * @param {{db: {query: Function}, clock: {now: Function}, mailer?: object}} deps Dependencias de la aplicación.
 * @returns {import('express').Router} Enrutador con las rutas internas.
 */
function createComplaintsRouter({ db, clock, mailer = null }) {
  const router = express.Router();
  const autenticar = requireAuth({ db, clock });

  /**
   * Arma los datos que la vista de detalle necesita.
   * @param {string} codigo Código del reclamo.
   * @param {object} usuario Usuario autenticado.
   * @returns {Promise<object>} Datos para renderizar el detalle.
   */
  const cargarDetalle = async (codigo, usuario, error = null, notificacionError = null) => {
    const reclamo = await findComplaintByCode(db, codigo);
    if (!reclamo) {
      throw new ErrorNoEncontrado(`El reclamo ${codigo} no existe.`);
    }

    const ahora = clock.now();
    const [historial, respuestas, avisos] = await Promise.all([
      listStateHistory(db, reclamo.id),
      listResponses(db, reclamo.id),
      listarAvisosPendientes({ db, clock }),
    ]);
    const enriquecido = enriquecerReclamo(reclamo, ahora);

    return {
      usuario,
      reclamo: sanitizeReclamo(enriquecido, usuario.rol),
      avisoAlerta:
        avisos.find((aviso) => aviso.reclamo_id === reclamo.id) || null,
      historial: historial.map((entrada) => ({
        ...entrada,
        fecha_hora_texto: formatDateTime(entrada.fecha_hora),
      })),
      respuestas: respuestas.map((respuesta) => ({
        ...respuesta,
        fecha_envio_texto: formatDateTime(respuesta.fecha_envio),
      })),
      transiciones: transicionesDesde(reclamo.estado_actual),
      puedeResponder:
        reclamo.estado_actual !== ESTADOS.CERRADO &&
        reclamo.estado_actual !== ESTADOS.ESCALADO,
      estados: LISTA_ESTADOS,
      horasRestantes: formatHours(enriquecido.horas_restantes),
      now: ahora,
      error,
      notificacionError,
    };
  };

  router.get('/api/reclamos', autenticar, async (req, res, next) => {
    try {
      const estado = req.query.estado ? String(req.query.estado) : undefined;
      const orden = normalizarOrden(req.query.orden);
      const reclamos = await listComplaints(db, { estado, orden });
      const ahora = clock.now();
      const sanitizados = enriquecerReclamos(reclamos, ahora).map((reclamo) =>
        sanitizeReclamo(reclamo, req.usuario.rol),
      );
      res.status(200).json({ reclamos: sanitizados, orden });
    } catch (error) {
      next(error);
    }
  });

  router.get('/api/reclamos/:codigo', autenticar, async (req, res, next) => {
    try {
      const reclamo = await findComplaintByCode(db, req.params.codigo);
      if (!reclamo) {
        next(new ErrorNoEncontrado(`El reclamo ${req.params.codigo} no existe.`));
        return;
      }
      const ahora = clock.now();
      const [historial, respuestas] = await Promise.all([
        listStateHistory(db, reclamo.id),
        listResponses(db, reclamo.id),
      ]);
      res.status(200).json({
        reclamo: sanitizeReclamo(enriquecerReclamo(reclamo, ahora), req.usuario.rol),
        historial,
        respuestas,
      });
    } catch (error) {
      next(error);
    }
  });

  // Carga el reclamo y el estado solicitado para que la validación de la
  // transición se aplique sobre el estado real del reclamo.
  const cargarContexto = async (req, res, next) => {
    try {
      const reclamo = await findComplaintByCode(db, req.params.codigo);
      if (!reclamo) {
        next(new ErrorNoEncontrado(`El reclamo ${req.params.codigo} no existe.`));
        return;
      }
      req.reclamo = reclamo;
      req.estadoSolicitado = req.body && req.body.estado ? String(req.body.estado) : null;
      next();
    } catch (error) {
      next(error);
    }
  };

  router.post(
    '/api/reclamos/:codigo/estado',
    autenticar,
    cargarContexto,
    async (req, res, next) => {
      try {
        const cuerpo = req.body || {};
        const { notificacion } = await cambiarEstado({
          db,
          clock,
          mailer,
          reclamo: req.reclamo,
          estado: req.estadoSolicitado,
          justificacion: cuerpo.justificacion,
          usuario: req.usuario,
        });

        const actualizado = await findComplaintByCode(db, req.reclamo.codigo_unico);
        res.status(200).json({
          mensaje: mensajeOperacion('Estado actualizado correctamente.', notificacion),
          notificacion: datosNotificacion(notificacion),
          reclamo: sanitizeReclamo(enriquecerReclamo(actualizado, clock.now()), req.usuario.rol),
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/api/reclamos/:codigo/respuestas', autenticar, async (req, res, next) => {
    try {
      const reclamo = await findComplaintByCode(db, req.params.codigo);
      if (!reclamo) {
        next(new ErrorNoEncontrado(`El reclamo ${req.params.codigo} no existe.`));
        return;
      }

      const cuerpo = req.body || {};
      const texto =
        typeof cuerpo.respuesta === 'string' ? cuerpo.respuesta : cuerpo.texto;

      const { notificacion } = await registrarRespuesta({
        db,
        clock,
        mailer,
        reclamo,
        texto,
        usuario: req.usuario,
      });

      const actualizado = await findComplaintByCode(db, reclamo.codigo_unico);

      res.status(201).json({
        mensaje: mensajeOperacion('Respuesta registrada correctamente.', notificacion),
        notificacion: datosNotificacion(notificacion),
        reclamo: sanitizeReclamo(enriquecerReclamo(actualizado, clock.now()), req.usuario.rol),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/interno/reclamos', autenticar, async (req, res, next) => {
    try {
      const estado = req.query.estado ? String(req.query.estado) : undefined;
      const orden = normalizarOrden(req.query.orden);
      const reclamos = await listComplaints(db, { estado, orden });
      const ahora = clock.now();
      const sanitizados = enriquecerReclamos(reclamos, ahora).map((reclamo) =>
        sanitizeReclamo(reclamo, req.usuario.rol),
      );
      const avisosAlertas = await listarAvisosPendientes({ db, clock });
      res.render('interno/bandeja', {
        usuario: req.usuario,
        reclamos: sanitizados,
        avisosAlertas,
        estados: LISTA_ESTADOS,
        estadoFiltro: estado || '',
        orden,
        now: ahora,
        aviso: leerAviso(req, res),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/interno/reclamos/:codigo', autenticar, async (req, res, next) => {
    try {
      const detalle = await cargarDetalle(req.params.codigo, req.usuario);
      res.render('interno/detalle', detalle);
    } catch (error) {
      next(error);
    }
  });

  router.get('/api/alertas/pendientes', autenticar, async (req, res, next) => {
    try {
      const avisos = await listarAvisosPendientes({ db, clock });
      res.status(200).json({ avisos });
    } catch (error) {
      next(error);
    }
  });

  router.post('/api/alertas/:id/atender', autenticar, async (req, res, next) => {
    try {
      const alertaId = parsearIdAlerta(req.params.id);
      const alerta = await atenderAlerta({ db, alertaId });
      res.status(200).json({
        mensaje: 'Alerta atendida correctamente.',
        alerta,
      });
    } catch (error) {
      next(error);
    }
  });

  router.post('/interno/alertas/:id/atender', autenticar, async (req, res, next) => {
    try {
      const alertaId = parsearIdAlerta(req.params.id);
      await atenderAlerta({ db, alertaId });
      res.redirect(302, '/interno/reclamos');
    } catch (error) {
      next(error);
    }
  });

  router.post('/interno/reclamos/:codigo/estado', autenticar, async (req, res, next) => {
    try {
      const reclamo = await findComplaintByCode(db, req.params.codigo);
      if (!reclamo) {
        next(new ErrorNoEncontrado(`El reclamo ${req.params.codigo} no existe.`));
        return;
      }

      const cuerpo = req.body || {};
      const estado = cuerpo.estado ? String(cuerpo.estado) : null;

      const { notificacion } = await cambiarEstado({
        db,
        clock,
        mailer,
        reclamo,
        estado,
        justificacion: cuerpo.justificacion,
        usuario: req.usuario,
      });

      if (!notificacion.enviado && notificacion.estado !== 'no aplica') {
        const mensaje = notificacion.detalle || notificacion.mensaje;
        guardarAviso(res, mensaje);
        const detalle = await cargarDetalle(
          req.params.codigo,
          req.usuario,
          null,
          mensaje,
        );
        res.status(200).render('interno/detalle', detalle);
        return;
      }

      res.redirect(302, `/interno/reclamos/${reclamo.codigo_unico}`);
    } catch (error) {
      if (error.status && error.status < 500) {
        const detalle = await cargarDetalle(req.params.codigo, req.usuario, error.message);
        res.status(error.status).render('interno/detalle', detalle);
        return;
      }
      next(error);
    }
  });

  router.post('/interno/reclamos/:codigo/respuestas', autenticar, async (req, res, next) => {
    try {
      const reclamo = await findComplaintByCode(db, req.params.codigo);
      if (!reclamo) {
        next(new ErrorNoEncontrado(`El reclamo ${req.params.codigo} no existe.`));
        return;
      }

      const cuerpo = req.body || {};
      const texto = typeof cuerpo.respuesta === 'string' ? cuerpo.respuesta : cuerpo.texto;

      const { notificacion } = await registrarRespuesta({
        db,
        clock,
        mailer,
        reclamo,
        texto,
        usuario: req.usuario,
      });

      if (!notificacion.enviado && notificacion.estado !== 'no aplica') {
        const mensaje = notificacion.detalle || notificacion.mensaje;
        guardarAviso(res, mensaje);
        const detalle = await cargarDetalle(req.params.codigo, req.usuario, null, mensaje);
        res.status(200).render('interno/detalle', detalle);
        return;
      }

      res.redirect(302, `/interno/reclamos/${reclamo.codigo_unico}`);
    } catch (error) {
      if (error.status && error.status < 500) {
        const detalle = await cargarDetalle(req.params.codigo, req.usuario, error.message);
        res.status(error.status).render('interno/detalle', detalle);
        return;
      }
      next(error);
    }
  });

  return router;
}

module.exports = { createComplaintsRouter, normalizarOrden };
