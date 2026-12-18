/**
 * Generación del código único e incremental de los reclamos.
 *
 * Formato: prefijo "RC-" seguido del número de secuencia con cero a la
 * izquierda hasta completar cuatro dígitos (RC-0001, RC-0002, ...).
 */

const PREFIJO_CODIGO = 'RC-';
const LARGO_SECUENCIA = 4;
const PATRON_CODIGO = /^RC-(\d+)$/;

/**
 * Formatea el número de secuencia como código único de reclamo.
 * @param {number|string} numero Secuencia del reclamo (empezando en 1).
 * @returns {string} Código con el formato RC-0001.
 */
function formatearCodigo(numero) {
  const secuencia = Math.trunc(Number(numero));
  if (!Number.isFinite(secuencia) || secuencia < 1) {
    throw new Error('El número de secuencia del reclamo debe ser un entero mayor o igual a 1.');
  }
  return PREFIJO_CODIGO + String(secuencia).padStart(LARGO_SECUENCIA, '0');
}

/**
 * Extrae la secuencia numérica de un código de reclamo existente.
 * @param {string} codigo Código con el formato RC-0001.
 * @returns {number|null} Secuencia del código o null si no tiene el formato esperado.
 */
function extraerSecuencia(codigo) {
  const coincidencia = PATRON_CODIGO.exec(String(codigo).trim().toUpperCase());
  return coincidencia ? Number(coincidencia[1]) : null;
}

/**
 * Calcula el siguiente código disponible a partir de los códigos ya registrados.
 * @param {string[]} codigosExistentes Códigos de reclamo ya persistidos.
 * @returns {string} Siguiente código secuencial con el formato RC-0001.
 */
function siguienteCodigo(codigosExistentes = []) {
  const mayorSecuencia = codigosExistentes.reduce((mayor, codigo) => {
    const secuencia = extraerSecuencia(codigo);
    return secuencia === null || secuencia <= mayor ? mayor : secuencia;
  }, 0);
  return formatearCodigo(mayorSecuencia + 1);
}

module.exports = {
  PREFIJO_CODIGO,
  LARGO_SECUENCIA,
  formatearCodigo,
  extraerSecuencia,
  siguienteCodigo,
};
