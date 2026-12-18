/**
 * Sanitización de los datos de contacto del cliente según el rol del
 * usuario autenticado.
 *
 * El contacto (teléfono o correo) solo es visible para el equipo de
 * atención y la Jefa de Servicio. Para el Gerente de Operaciones los
 * campos `dato_contacto` y `tipo_contacto` se eliminan del objeto, de
 * modo que ningún serializador (API, vistas HTML ni exportación Excel)
 * pueda filtrarlos por descuido.
 */

const ROL_ATENCION_CLIENTE = 'Atención al Cliente';
const ROL_JEFA_SERVICIO = 'Jefa de Servicio';

const ROLES_CON_ACCESO_A_CONTACTO = [ROL_ATENCION_CLIENTE, ROL_JEFA_SERVICIO];

const CAMPOS_DE_CONTACTO = ['dato_contacto', 'tipo_contacto'];

/**
 * Indica si el rol tiene permiso para ver los datos de contacto.
 * @param {string} rol Nombre del rol del usuario autenticado.
 * @returns {boolean} True si el rol puede ver el contacto del cliente.
 */
function puedeVerContacto(rol) {
  return ROLES_CON_ACCESO_A_CONTACTO.includes(rol);
}

/**
 * Devuelve la copia sanitizada de un reclamo para el rol indicado.
 * @param {object} reclamo Objeto con los datos del reclamo.
 * @param {string} rol Nombre del rol del usuario autenticado.
 * @returns {object} Copia del reclamo sin los campos de contacto si el rol no tiene permiso.
 */
function sanitizeReclamo(reclamo, rol) {
  if (!reclamo || typeof reclamo !== 'object') {
    return reclamo;
  }

  const copia = { ...reclamo };
  if (puedeVerContacto(rol)) {
    return copia;
  }

  for (const campo of CAMPOS_DE_CONTACTO) {
    delete copia[campo];
  }
  return copia;
}

/**
 * Sanitiza una lista de reclamos para el rol indicado.
 * @param {object[]} reclamos Lista de reclamos.
 * @param {string} rol Nombre del rol del usuario autenticado.
 * @returns {object[]} Lista de reclamos sanitizados.
 */
function sanitizarReclamos(reclamos = [], rol) {
  return reclamos.map((reclamo) => sanitizeReclamo(reclamo, rol));
}

module.exports = {
  ROL_ATENCION_CLIENTE,
  ROL_JEFA_SERVICIO,
  ROLES_CON_ACCESO_A_CONTACTO,
  CAMPOS_DE_CONTACTO,
  puedeVerContacto,
  sanitizeReclamo,
  sanitizarReclamos,
};
