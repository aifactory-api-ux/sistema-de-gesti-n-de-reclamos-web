/**
 * Errores de la aplicación con su código HTTP asociado.
 *
 * Las rutas lanzan estas clases y el manejador central de errores las
 * traduce a una respuesta JSON con el mensaje ya redactado en español,
 * de modo que ningún error de negocio termine como un 500.
 */

/** Error de negocio con respuesta HTTP asociada. */
class ErrorAplicacion extends Error {
  /**
   * @param {string} mensaje Mensaje que se muestra al usuario.
   * @param {{status?: number, codigo?: string}} [opciones] Datos de la respuesta.
   */
  constructor(mensaje, { status = 400, codigo = 'ERROR' } = {}) {
    super(mensaje);
    this.name = new.target.name;
    this.status = status;
    this.codigo = codigo;
  }
}

/** Credenciales ausentes, inválidas o sesión expirada. */
class ErrorNoAutorizado extends ErrorAplicacion {
  /**
   * @param {string} [mensaje] Mensaje de la respuesta.
   */
  constructor(mensaje = 'No estás autenticado. Inicia sesión nuevamente.') {
    super(mensaje, { status: 401, codigo: 'NO_AUTORIZADO' });
  }
}

/** El usuario autenticado no tiene el permiso requerido. */
class ErrorSinPermiso extends ErrorAplicacion {
  /**
   * @param {string} [mensaje] Mensaje de la respuesta.
   */
  constructor(mensaje = 'No tienes permisos para realizar esta acción.') {
    super(mensaje, { status: 403, codigo: 'SIN_PERMISO' });
  }
}

/** El recurso solicitado no existe. */
class ErrorNoEncontrado extends ErrorAplicacion {
  /**
   * @param {string} [mensaje] Mensaje de la respuesta.
   */
  constructor(mensaje = 'El recurso solicitado no existe.') {
    super(mensaje, { status: 404, codigo: 'NO_ENCONTRADO' });
  }
}

/** Los datos recibidos no cumplen el contrato de entrada. */
class ErrorValidacion extends ErrorAplicacion {
  /**
   * @param {string} [mensaje] Mensaje de la respuesta.
   * @param {{errores?: {campo: string, mensaje: string}[]}} [opciones] Errores por campo.
   */
  constructor(mensaje = 'Los datos enviados no son válidos.', { errores = [] } = {}) {
    super(mensaje, { status: 400, codigo: 'VALIDACION' });
    this.errores = errores;
  }
}

/** Se superó el límite de peticiones permitido para un origen. */
class ErrorLimiteAlcanzado extends ErrorAplicacion {
  /**
   * @param {string} [mensaje] Mensaje de la respuesta.
   */
  constructor(mensaje = 'Has alcanzado el límite de envíos permitidos. Espera un minuto antes de intentarlo nuevamente.') {
    super(mensaje, { status: 429, codigo: 'LIMITE_ENVIOS' });
  }
}

module.exports = {
  ErrorAplicacion,
  ErrorLimiteAlcanzado,
  ErrorNoAutorizado,
  ErrorSinPermiso,
  ErrorNoEncontrado,
  ErrorValidacion,
};
