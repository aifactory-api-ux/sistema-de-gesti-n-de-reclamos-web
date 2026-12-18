/**
 * Servicio de registro de reclamos desde el formulario público.
 *
 * Concentra las reglas del ingreso de un reclamo: validación de los datos
 * obligatorios, resolución del cliente, asignación del código único
 * incremental, cálculo del límite de 48 horas, detección de reclamos
 * repetidos y escritura de la entrada de auditoría del registro.
 */

const { siguienteCodigo } = require('../domain/codigo');
const { ESTADOS } = require('../domain/estados');
const { ErrorValidacion } = require('../domain/errores');
const { calcularFechaLimite } = require('../domain/sla');
const { calcularInicioVentana } = require('../domain/repeticion');
const { validarReclamoPublico, CANALES_VALIDOS } = require('../domain/validacion');
const {
  findCanalByCodigo,
  findClientByContacto,
  findRecentComplaintByOrder,
  insertClient,
  insertComplaint,
  insertStateHistory,
  listComplaintCodes,
} = require('../repositories/reclamoRepository');

/** Justificación que queda registrada en la auditoría del ingreso público. */
const JUSTIFICACION_REGISTRO = 'Registro desde el formulario público.';

/** Tipo de contacto del cliente registrado desde el formulario web. */
const TIPO_CONTACTO_CORREO = 'Correo';

/**
 * Resuelve el cliente del reclamo: reutiliza el cliente registrado con el
 * mismo contacto o, si no existe, lo da de alta.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{nombre: string, contacto: string}} datos Datos del formulario.
 * @param {Date} fechaRegistro Momento del registro.
 * @returns {Promise<object>} Cliente resuelto.
 */
async function resolverCliente(db, { nombre, contacto }, fechaRegistro) {
  const existente = await findClientByContacto(db, contacto);
  if (existente) {
    return existente;
  }

  return insertClient(db, {
    nombre,
    contacto,
    tipoContacto: TIPO_CONTACTO_CORREO,
    fechaRegistro,
  });
}

/**
 * Busca el reclamo previo del mismo cliente y número de pedido que debe
 * asociarse al reclamo nuevo.
 *
 * Solo hay asociación cuando existe un reclamo del mismo cliente con el
 * mismo número de pedido registrado dentro de los últimos 7 días; sin número
 * de pedido no hay clave de comparación posible.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {{clienteId: number, numeroPedido: string|null, fechaRegistro: Date}} datos Datos del reclamo nuevo.
 * @returns {Promise<object|null>} Reclamo previo a asociar o null.
 */
async function detectarReclamoPrevio(db, { clienteId, numeroPedido, fechaRegistro }) {
  if (!numeroPedido) {
    return null;
  }

  return findRecentComplaintByOrder(db, {
    clienteId,
    numeroPedido,
    desde: calcularInicioVentana(fechaRegistro),
    hasta: fechaRegistro,
  });
}

/**
 * Registra un reclamo enviado por el formulario público.
 * @param {{nombre: string, contacto: string, canal: string, descripcion: string, numero_pedido?: string}} datos Datos del formulario.
 * @param {{db: {query: Function}, clock: {now: Function}}} deps Dependencias de la aplicación.
 * @returns {Promise<object>} Reclamo registrado.
 * @throws {ErrorValidacion} Cuando los datos obligatorios no son válidos.
 */
async function registrarReclamo(datos, { db, clock }) {
  const errores = validarReclamoPublico(datos);
  if (errores.length > 0) {
    throw new ErrorValidacion('Revisa los campos obligatorios del formulario.', { errores });
  }

  const canal = await findCanalByCodigo(db, datos.canal);
  if (!canal) {
    throw new ErrorValidacion('El canal seleccionado no es válido.', {
      errores: [
        {
          campo: 'canal',
          mensaje: `El canal debe ser uno de los siguientes: ${CANALES_VALIDOS.join(', ')}.`,
        },
      ],
    });
  }

  const fechaRegistro = clock.now();
  const cliente = await resolverCliente(db, datos, fechaRegistro);
  const codigo = siguienteCodigo(await listComplaintCodes(db));
  const numeroPedido = datos.numero_pedido ? String(datos.numero_pedido).trim() : null;

  // Un reclamo repetido del mismo cliente y pedido queda asociado al reclamo
  // anterior, de modo que el equipo de atención vea el historial en un solo caso.
  const reclamoPrevio = await detectarReclamoPrevio(db, {
    clienteId: cliente.id,
    numeroPedido,
    fechaRegistro,
  });

  const reclamo = await insertComplaint(db, {
    codigo,
    clienteId: cliente.id,
    canalId: canal.id,
    numeroPedido: numeroPedido || null,
    descripcion: String(datos.descripcion).trim(),
    estado: ESTADOS.NUEVO,
    fechaRegistro,
    fechaLimite: calcularFechaLimite(fechaRegistro),
    reclamoAsociadoId: reclamoPrevio ? reclamoPrevio.id : null,
  });

  await insertStateHistory(db, {
    reclamoId: reclamo.id,
    usuarioId: null,
    estadoAnterior: null,
    estadoNuevo: ESTADOS.NUEVO,
    justificacion: JUSTIFICACION_REGISTRO,
    fechaHora: fechaRegistro,
  });

  return {
    ...reclamo,
    nombre_completo: cliente.nombre_completo,
    canal: canal.codigo,
    reclamo_asociado_codigo: reclamoPrevio ? reclamoPrevio.codigo_unico : null,
  };
}

module.exports = { JUSTIFICACION_REGISTRO, registrarReclamo, resolverCliente, detectarReclamoPrevio };
