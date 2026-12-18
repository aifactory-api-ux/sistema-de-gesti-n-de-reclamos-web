/**
 * Reglas de detección de reclamos repetidos.
 *
 * Un reclamo se considera repetición de otro cuando el mismo cliente
 * registra un nuevo reclamo con el mismo número de pedido dentro de una
 * ventana de 7 días contados hacia atrás desde el momento del registro.
 *
 * Las funciones son puras y reciben la fecha "actual" por parámetro para que
 * las pruebas no dependan del reloj real.
 */

/** Días hacia atrás que se revisan para detectar un reclamo repetido. */
const DIAS_VENTANA_REPETICION = 7;

const MILISEGUNDOS_POR_DIA = 24 * 60 * 60 * 1000;

/**
 * Calcula el inicio de la ventana de repetición.
 * @param {Date|string} fechaRegistro Momento del registro del reclamo nuevo.
 * @returns {Date} Instante a partir del cual se buscan reclamos anteriores.
 */
function calcularInicioVentana(fechaRegistro) {
  const instante = new Date(fechaRegistro);
  return new Date(instante.getTime() - DIAS_VENTANA_REPETICION * MILISEGUNDOS_POR_DIA);
}

/**
 * Indica si un reclamo previo cae dentro de la ventana de repetición.
 * @param {Date|string} fechaPrevia Fecha de registro del reclamo previo.
 * @param {Date|string} fechaRegistro Momento del registro del reclamo nuevo.
 * @returns {boolean} True si el reclamo previo está dentro de la ventana.
 */
function dentroDeVentana(fechaPrevia, fechaRegistro) {
  const previa = new Date(fechaPrevia).getTime();
  const inicio = calcularInicioVentana(fechaRegistro).getTime();
  const actual = new Date(fechaRegistro).getTime();

  return Number.isFinite(previa) && previa >= inicio && previa <= actual;
}

module.exports = {
  DIAS_VENTANA_REPETICION,
  calcularInicioVentana,
  dentroDeVentana,
};
