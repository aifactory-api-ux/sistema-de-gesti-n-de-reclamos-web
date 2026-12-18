/**
 * Utilidades de formato para las vistas HTML.
 *
 * Se formatea manualmente para no depender de los datos de configuración
 * regional (ICU) disponibles en la imagen del contenedor.
 */

/**
 * Rellena un número con ceros a la izquierda.
 * @param {number} valor Número a rellenar.
 * @param {number} [largo] Largo final.
 * @returns {string} Texto con ceros a la izquierda.
 */
function pad(valor, largo = 2) {
  return String(valor).padStart(largo, '0');
}

/**
 * Convierte una fecha en el formato local dd/mm/aaaa hh:mm.
 * @param {Date|string|null|undefined} fecha Fecha a formatear.
 * @returns {string} Fecha formateada o cadena vacía.
 */
function formatDateTime(fecha) {
  if (!fecha) {
    return '';
  }
  const momento = new Date(fecha);
  if (Number.isNaN(momento.getTime())) {
    return '';
  }
  return `${pad(momento.getDate())}/${pad(momento.getMonth() + 1)}/${momento.getFullYear()} ${pad(
    momento.getHours(),
  )}:${pad(momento.getMinutes())}`;
}

/**
 * Convierte una fecha en el formato local dd/mm/aaaa.
 * @param {Date|string|null|undefined} fecha Fecha a formatear.
 * @returns {string} Fecha formateada o cadena vacía.
 */
function formatDate(fecha) {
  return formatDateTime(fecha).split(' ')[0];
}

/**
 * Formatea una cantidad de horas con un decimal.
 * @param {number} horas Cantidad de horas.
 * @returns {string} Texto formateado.
 */
function formatHours(horas) {
  const valor = Number(horas);
  if (!Number.isFinite(valor)) {
    return '0';
  }
  return String(Math.round(valor * 10) / 10);
}

module.exports = { formatDate, formatDateTime, formatHours };
