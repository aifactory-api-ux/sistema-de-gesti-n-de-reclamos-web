/**
 * Servicio de métricas del reporte de operaciones.
 *
 * Calcula los totales por estado y el tiempo promedio de respuesta de los
 * reclamos cerrados dentro de un rango de fechas. El rango por defecto
 * cubre el último mes, que es el período que consulta la gerencia.
 *
 * El servicio también arma la exportación a Excel: las filas se construyen
 * con una proyección explícita de campos, de modo que el contacto del
 * cliente (teléfono o correo) nunca llegue al libro exportado.
 */

const ExcelJS = require('exceljs');

const { ESTADOS, LISTA_ESTADOS } = require('../domain/estados');
const { listComplaints } = require('../repositories/reclamoRepository');
const { formatDateTime } = require('../utils/formato');

/** Días que cubre el rango por defecto del reporte. */
const DIAS_RANGO_POR_DEFECTO = 30;

const MILISEGUNDOS_POR_HORA = 60 * 60 * 1000;

/** Nombre de la hoja del libro exportado. */
const NOMBRE_HOJA_EXPORT = 'Reclamos';

/**
 * Columnas del libro exportado, en el orden en que se muestran.
 *
 * La proyección no contempla ningún campo de contacto del cliente: la
 * exclusión es obligatoria para cualquier rol que exporte el reporte.
 */
const COLUMNAS_EXPORT = [
  { header: 'Numero Reclamo', key: 'numero_reclamo', width: 16 },
  { header: 'Nombre Cliente', key: 'nombre_cliente', width: 32 },
  { header: 'Numero Pedido', key: 'numero_pedido', width: 18 },
  { header: 'Descripcion', key: 'descripcion', width: 48 },
  { header: 'Canal', key: 'canal', width: 14 },
  { header: 'Estado', key: 'estado', width: 16 },
  { header: 'Fecha Registro', key: 'fecha_registro', width: 20 },
  { header: 'Fecha Limite', key: 'fecha_limite', width: 20 },
  { header: 'Fecha Cierre', key: 'fecha_cierre', width: 20 },
  { header: 'Ejecutivo Asignado', key: 'ejecutivo_asignado', width: 28 },
];

/**
 * Calcula el rango por defecto: el último mes hasta el momento actual.
 * @param {Date} [ahora] Momento actual.
 * @returns {{desde: Date, hasta: Date}} Rango de fechas del reporte.
 */
function rangoPorDefecto(ahora = new Date()) {
  const hasta = new Date(ahora.getTime());
  const desde = new Date(hasta.getTime() - DIAS_RANGO_POR_DEFECTO * 24 * MILISEGUNDOS_POR_HORA);

  return { desde, hasta };
}

/**
 * Calcula los indicadores del reporte para el rango indicado.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {Date} desde Inicio del rango.
 * @param {Date} hasta Fin del rango.
 * @returns {Promise<{por_estado: Record<string, number>, total: number, promedio_horas_respuesta: number|null, reclamos: object[]}>} Métricas del rango.
 */
async function calcularMetricas(db, desde, hasta) {
  const reclamos = await listComplaints(db, { desde, hasta, orden: 'fecha' });

  const porEstado = {};
  for (const estado of LISTA_ESTADOS) {
    porEstado[estado] = 0;
  }

  let horasAcumuladas = 0;
  let cerrados = 0;

  for (const reclamo of reclamos) {
    porEstado[reclamo.estado_actual] = (porEstado[reclamo.estado_actual] || 0) + 1;

    if (reclamo.estado_actual === ESTADOS.CERRADO && reclamo.fecha_cierre) {
      const horas =
        (new Date(reclamo.fecha_cierre).getTime() - new Date(reclamo.fecha_registro).getTime()) /
        MILISEGUNDOS_POR_HORA;
      horasAcumuladas += horas;
      cerrados += 1;
    }
  }

  return {
    por_estado: porEstado,
    total: reclamos.length,
    promedio_horas_respuesta:
      cerrados > 0 ? Math.round((horasAcumuladas / cerrados) * 10) / 10 : null,
    reclamos,
  };
}

/**
 * Construye las filas del libro exportado a partir de los reclamos.
 *
 * La proyección copia únicamente los campos del reporte, por lo que el
 * contacto del cliente (teléfono o correo) queda excluido del archivo
 * independientemente del rol que exporte.
 * @param {object[]} reclamos Reclamos del rango a exportar.
 * @returns {object[]} Filas con los datos de cada reclamo.
 */
function construirFilasExport(reclamos = []) {
  return reclamos.map((reclamo) => ({
    numero_reclamo: reclamo.codigo_unico || '',
    nombre_cliente: reclamo.nombre_completo || '',
    numero_pedido: reclamo.numero_pedido || '',
    descripcion: reclamo.descripcion || '',
    canal: reclamo.canal || '',
    estado: reclamo.estado_actual || '',
    fecha_registro: formatDateTime(reclamo.fecha_registro),
    fecha_limite: formatDateTime(reclamo.fecha_limite),
    fecha_cierre: reclamo.fecha_cierre ? formatDateTime(reclamo.fecha_cierre) : '',
    ejecutivo_asignado: reclamo.ejecutivo_nombre || 'Sin asignar',
  }));
}

/**
 * Genera el libro Excel con una fila por reclamo del rango.
 * @param {object[]} reclamos Reclamos del rango a exportar.
 * @returns {Promise<Buffer>} Contenido del archivo `.xlsx`.
 */
async function generarLibroExcel(reclamos = []) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Gestión de Reclamos';
  libro.created = new Date();

  const hoja = libro.addWorksheet(NOMBRE_HOJA_EXPORT);
  hoja.columns = COLUMNAS_EXPORT;
  hoja.getRow(1).font = { bold: true };
  hoja.views = [{ state: 'frozen', ySplit: 1 }];

  for (const fila of construirFilasExport(reclamos)) {
    hoja.addRow(fila);
  }

  const contenido = await libro.xlsx.writeBuffer();
  return Buffer.isBuffer(contenido) ? contenido : Buffer.from(contenido);
}

/**
 * Lista los reclamos del rango indicado para la exportación.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {Date} desde Inicio del rango.
 * @param {Date} hasta Fin del rango.
 * @returns {Promise<object[]>} Reclamos del rango.
 */
async function listarReclamosParaExportar(db, desde, hasta) {
  return listComplaints(db, { desde, hasta, orden: 'fecha' });
}

module.exports = {
  COLUMNAS_EXPORT,
  DIAS_RANGO_POR_DEFECTO,
  NOMBRE_HOJA_EXPORT,
  calcularMetricas,
  construirFilasExport,
  generarLibroExcel,
  listarReclamosParaExportar,
  rangoPorDefecto,
};
