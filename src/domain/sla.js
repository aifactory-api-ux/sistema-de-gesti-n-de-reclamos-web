/**
 * Reglas de SLA: límite de 48 horas desde el registro, conteo del tiempo
 * transcurrido solo en los estados abiertos y alerta preventiva a las 36
 * horas.
 *
 * Todas las funciones son puras y reciben la fecha "actual" por parámetro
 * para que las pruebas no dependan del reloj real.
 */

const { ESTADOS_ABIERTOS } = require('./estados');

/** Horas de respuesta comprometidas desde el registro del reclamo. */
const LIMITE_HORAS_SLA = 48;

/** Horas de transcurrido a partir de las cuales se emite la alerta preventiva. */
const UMBRAL_ALERTA_HORAS = 36;

/** Tipo de alerta generado al alcanzar el umbral preventivo. */
const TIPO_ALERTA_PREVENTIVA = 'preventiva';

const MILISEGUNDOS_POR_HORA = 60 * 60 * 1000;

/**
 * Redondea a dos decimales para evitar ruido de punto flotante.
 * @param {number} valor Valor a redondear.
 * @returns {number} Valor redondeado.
 */
function redondearHoras(valor) {
  return Math.round(valor * 100) / 100;
}

/**
 * Indica si el reclamo está en un estado abierto (Nuevo o En revisión).
 * @param {string} estado Estado actual del reclamo.
 * @returns {boolean} True si el reclamo sigue abierto.
 */
function esNuevoOEnRevision(estado) {
  return ESTADOS_ABIERTOS.includes(estado);
}

/**
 * Calcula la fecha límite de respuesta (48 horas desde el registro).
 * @param {Date|string} fechaRegistro Momento de registro del reclamo.
 * @returns {Date} Fecha límite de respuesta.
 */
function calcularFechaLimite(fechaRegistro) {
  return new Date(new Date(fechaRegistro).getTime() + LIMITE_HORAS_SLA * MILISEGUNDOS_POR_HORA);
}

/**
 * Calcula las horas transcurridas desde el registro del reclamo.
 * @param {Date|string} fechaRegistro Momento de registro del reclamo.
 * @param {Date|string} [ahora] Momento actual.
 * @param {string} [estado] Estado actual del reclamo; si se informa y no es
 *   un estado abierto, el resultado es 0.
 * @returns {number} Horas transcurridas.
 */
function horasTranscurridas(fechaRegistro, ahora = new Date(), estado) {
  if (estado !== undefined && !esNuevoOEnRevision(estado)) {
    return 0;
  }
  const diferencia = new Date(ahora).getTime() - new Date(fechaRegistro).getTime();
  if (!Number.isFinite(diferencia) || diferencia <= 0) {
    return 0;
  }
  return redondearHoras(diferencia / MILISEGUNDOS_POR_HORA);
}

/**
 * Calcula las horas restantes hasta la fecha límite de respuesta.
 * @param {Date|string} fechaLimite Fecha límite de respuesta.
 * @param {Date|string} [ahora] Momento actual.
 * @returns {number} Horas restantes; negativo cuando el reclamo está vencido.
 */
function horasRestantes(fechaLimite, ahora = new Date()) {
  const diferencia = new Date(fechaLimite).getTime() - new Date(ahora).getTime();
  if (!Number.isFinite(diferencia)) {
    return 0;
  }
  return redondearHoras(diferencia / MILISEGUNDOS_POR_HORA);
}

/**
 * Genera la alerta preventiva cuando se alcanza el umbral de 36 horas.
 * @param {number} horas Horas transcurridas desde el registro.
 * @returns {{horas_transcurridas: number, tipo_alerta: string}|null} Datos de
 *   la alerta o null si todavía no corresponde emitirla.
 */
function generarAlerta(horas) {
  const transcurridas = Number(horas);
  if (!Number.isFinite(transcurridas) || transcurridas < UMBRAL_ALERTA_HORAS) {
    return null;
  }
  return {
    horas_transcurridas: transcurridas,
    tipo_alerta: TIPO_ALERTA_PREVENTIVA,
  };
}

module.exports = {
  LIMITE_HORAS_SLA,
  UMBRAL_ALERTA_HORAS,
  TIPO_ALERTA_PREVENTIVA,
  esNuevoOEnRevision,
  calcularFechaLimite,
  horasTranscurridas,
  horasRestantes,
  generarAlerta,
};
