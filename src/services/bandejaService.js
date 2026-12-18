/**
 * Servicio de la bandeja interna de reclamos.
 *
 * Concentra el cálculo de los indicadores de SLA que se muestran en la
 * bandeja y en el detalle: tiempo transcurrido en los estados abiertos,
 * antigüedad del caso, horas restantes hasta el límite de 48 horas y la
 * clasificación de urgencia. Todas las funciones son puras y reciben el
 * momento actual por parámetro para que las pruebas no dependan del
 * reloj real.
 */

const { LIMITE_HORAS_SLA, horasRestantes, horasTranscurridas } = require('../domain/sla');

const MILISEGUNDOS_POR_HORA = 60 * 60 * 1000;
const MILISEGUNDOS_POR_DIA = 24 * MILISEGUNDOS_POR_HORA;

/** Horas restantes a partir de las cuales el caso se considera crítico. */
const UMBRAL_CRITICO_HORAS = 12;

/** Horas restantes a partir de las cuales el caso se considera próximo al límite. */
const UMBRAL_PROXIMO_HORAS = 24;

/**
 * Redondea a dos decimales para evitar ruido de punto flotante.
 * @param {number} valor Valor a redondear.
 * @returns {number} Valor redondeado.
 */
function redondearHoras(valor) {
  return Math.round(valor * 100) / 100;
}

/**
 * Calcula la antigüedad del reclamo en horas desde su registro.
 * @param {Date|string} fechaRegistro Momento de registro del reclamo.
 * @param {Date|string} ahora Momento actual.
 * @returns {number} Horas transcurridas desde el registro.
 */
function antiguedadHoras(fechaRegistro, ahora) {
  const diferencia = new Date(ahora).getTime() - new Date(fechaRegistro).getTime();
  if (!Number.isFinite(diferencia) || diferencia <= 0) {
    return 0;
  }
  return redondearHoras(diferencia / MILISEGUNDOS_POR_HORA);
}

/**
 * Clasifica la urgencia del reclamo según las horas restantes.
 * @param {number} horasRestantes Horas restantes hasta el límite de 48 horas.
 * @returns {string} Clave de urgencia: `vencido`, `critico`, `proximo` u `ok`.
 */
function clasificarUrgencia(horasRestantes) {
  if (horasRestantes < 0) {
    return 'vencido';
  }
  if (horasRestantes <= UMBRAL_CRITICO_HORAS) {
    return 'critico';
  }
  if (horasRestantes <= UMBRAL_PROXIMO_HORAS) {
    return 'proximo';
  }
  return 'ok';
}

/**
 * Añade a un reclamo los indicadores de SLA y antigüedad.
 * @param {object} reclamo Reclamo con los datos del contrato.
 * @param {Date} ahora Momento actual de la aplicación.
 * @returns {object} Copia del reclamo con los indicadores calculados.
 */
function enriquecerReclamo(reclamo, ahora) {
  const restantes = horasRestantes(reclamo.fecha_limite, ahora);
  const antiguedad = antiguedadHoras(reclamo.fecha_registro, ahora);

  return {
    ...reclamo,
    horas_transcurridas: horasTranscurridas(reclamo.fecha_registro, ahora, reclamo.estado_actual),
    antiguedad_horas: antiguedad,
    antiguedad_dias: Math.floor(antiguedad / 24),
    horas_restantes: restantes,
    sla_vencido: restantes < 0,
    estado_sla: clasificarUrgencia(restantes),
    limite_horas_sla: LIMITE_HORAS_SLA,
  };
}

/**
 * Añade los indicadores de SLA a una lista de reclamos.
 * @param {object[]} reclamos Lista de reclamos.
 * @param {Date} ahora Momento actual de la aplicación.
 * @returns {object[]} Reclamos con los indicadores calculados.
 */
function enriquecerReclamos(reclamos = [], ahora) {
  return reclamos.map((reclamo) => enriquecerReclamo(reclamo, ahora));
}

module.exports = {
  UMBRAL_CRITICO_HORAS,
  UMBRAL_PROXIMO_HORAS,
  antiguedadHoras,
  clasificarUrgencia,
  enriquecerReclamo,
  enriquecerReclamos,
};
