/**
 * Rutas internas del reporte de operaciones.
 *
 * La página del reporte muestra los indicadores del período seleccionado
 * (totales por estado y tiempo promedio de respuesta) junto con el detalle
 * de los reclamos del rango. Los datos de contacto del cliente se ocultan
 * para los roles sin permiso, igual que en el resto del panel.
 */

const express = require('express');

const { sanitizeReclamo } = require('../domain/sanitizacion');
const { requireAuth } = require('../middleware/auth');
const { formatDateTime } = require('../utils/formato');
const {
  calcularMetricas,
  generarLibroExcel,
  listarReclamosParaExportar,
  rangoPorDefecto,
} = require('../services/reporteService');

/**
 * Convierte una fecha en el formato `YYYY-MM-DD` de los campos de fecha.
 * @param {Date|string} fecha Fecha a formatear.
 * @returns {string} Fecha formateada.
 */
function formatearFechaIso(fecha) {
  const momento = new Date(fecha);
  if (Number.isNaN(momento.getTime())) {
    return '';
  }

  const mes = String(momento.getMonth() + 1).padStart(2, '0');
  const dia = String(momento.getDate()).padStart(2, '0');

  return `${momento.getFullYear()}-${mes}-${dia}`;
}

/**
 * Interpreta el rango solicitado en la consulta y aplica el rango por
 * defecto cuando las fechas informadas no son válidas.
 * @param {object} consulta Parámetros de la consulta.
 * @param {Date} ahora Momento actual.
 * @returns {{desde: Date, hasta: Date}} Rango efectivo del reporte.
 */
function leerRango(consulta = {}, ahora = new Date()) {
  const porDefecto = rangoPorDefecto(ahora);
  const desde = new Date(`${consulta.desde}T00:00:00`);
  const hasta = new Date(`${consulta.hasta}T23:59:59.999`);

  return {
    desde: Number.isNaN(desde.getTime()) ? porDefecto.desde : desde,
    hasta: Number.isNaN(hasta.getTime()) ? porDefecto.hasta : hasta,
  };
}

/** Tipo de contenido del libro Excel exportado. */
const TIPO_CONTENIDO_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * Crea el enrutador del reporte.
 * @param {{db: {query: Function}, clock: {now: Function}}} deps Dependencias de la aplicación.
 * @returns {import('express').Router} Enrutador con la página del reporte.
 */
function createReportesRouter({ db, clock }) {
  const router = express.Router();
  const autenticar = requireAuth({ db, clock });

  router.get('/interno/reporte', autenticar, async (req, res, next) => {
    try {
      const { desde, hasta } = leerRango(req.query, clock.now());
      const metricas = await calcularMetricas(db, desde, hasta);

      res.render('interno/reporte', {
        usuario: req.usuario,
        metricas,
        reclamos: metricas.reclamos.map((reclamo) => sanitizeReclamo(reclamo, req.usuario.rol)),
        estados: Object.keys(metricas.por_estado),
        desde: formatearFechaIso(desde),
        hasta: formatearFechaIso(hasta),
        desdeTexto: formatDateTime(desde),
        hastaTexto: formatDateTime(hasta),
      });
    } catch (error) {
      next(error);
    }
  });

  router.get('/interno/reporte/exportar', autenticar, async (req, res, next) => {
    try {
      const { desde, hasta } = leerRango(req.query, clock.now());
      const reclamos = await listarReclamosParaExportar(db, desde, hasta);
      const libro = await generarLibroExcel(reclamos);

      const nombreArchivo = `reporte-reclamos-${formatearFechaIso(desde)}_${formatearFechaIso(
        hasta,
      )}.xlsx`;

      res.setHeader('Content-Type', TIPO_CONTENIDO_XLSX);
      res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
      res.status(200).send(libro);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = { createReportesRouter, formatearFechaIso, leerRango, TIPO_CONTENIDO_XLSX };
