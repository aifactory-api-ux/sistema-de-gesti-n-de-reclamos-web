/**
 * Máquina de estados del reclamo.
 *
 * El flujo estándar admite únicamente cuatro transiciones:
 *   Nuevo -> En revisión -> Respondido -> Cerrado | Escalado
 *
 * `Escalado` es un estado terminal dentro del prototipo: el reclamo escalado
 * no admite nuevos movimientos de estado, por lo que el mapa de transiciones
 * no contempla ningún recorrido adicional ni rutas alternativas según el rol
 * que ejecuta el cambio.
 */

const ESTADOS = {
  NUEVO: 'Nuevo',
  EN_REVISION: 'En revisión',
  RESPONDIDO: 'Respondido',
  CERRADO: 'Cerrado',
  ESCALADO: 'Escalado',
};

const LISTA_ESTADOS = Object.values(ESTADOS);

/** Estados en los que el reclamo sigue abierto y el SLA sigue corriendo. */
const ESTADOS_ABIERTOS = [ESTADOS.NUEVO, ESTADOS.EN_REVISION];

/** Transiciones válidas del flujo de atención. */
const TRANSICIONES_PERMITIDAS = {
  [ESTADOS.NUEVO]: [ESTADOS.EN_REVISION],
  [ESTADOS.EN_REVISION]: [ESTADOS.RESPONDIDO],
  [ESTADOS.RESPONDIDO]: [ESTADOS.CERRADO, ESTADOS.ESCALADO],
  [ESTADOS.CERRADO]: [],
  [ESTADOS.ESCALADO]: [],
};

/**
 * Indica si un estado corresponde a un reclamo abierto (Nuevo o En revisión).
 * @param {string} estado Estado actual del reclamo.
 * @returns {boolean} True si el reclamo sigue abierto.
 */
function esEstadoAbierto(estado) {
  return ESTADOS_ABIERTOS.includes(estado);
}

/**
 * Indica si un estado pertenece al catálogo de estados del reclamo.
 * @param {string} estado Estado a verificar.
 * @returns {boolean} True si el estado es válido.
 */
function esEstadoValido(estado) {
  return LISTA_ESTADOS.includes(estado);
}

/**
 * Valida una transición de estado.
 * @param {string} desde Estado actual del reclamo.
 * @param {string} hacia Estado destino.
 * @returns {boolean} True si la transición está permitida.
 */
function esTransicionValida(desde, hacia) {
  const destinos = TRANSICIONES_PERMITIDAS[desde];
  return Array.isArray(destinos) && destinos.includes(hacia);
}

/**
 * Lista los destinos permitidos desde un estado.
 * @param {string} desde Estado actual del reclamo.
 * @returns {string[]} Estados destino permitidos.
 */
function transicionesDesde(desde) {
  return [...(TRANSICIONES_PERMITIDAS[desde] || [])];
}

module.exports = {
  ESTADOS,
  LISTA_ESTADOS,
  ESTADOS_ABIERTOS,
  TRANSICIONES_PERMITIDAS,
  esEstadoAbierto,
  esEstadoValido,
  esTransicionValida,
  transicionesDesde,
};
