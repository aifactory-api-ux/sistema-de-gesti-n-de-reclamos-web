/**
 * Validaciones de entrada del formulario público de reclamos y de la
 * respuesta formal del equipo de atención.
 *
 * Cada error identifica el campo que falló (`campo`) y un mensaje
 * específico en español (`mensaje`), para poder mostrarse junto al
 * campo correspondiente en la interfaz.
 */

const CANALES_VALIDOS = ['Correo', 'WhatsApp', 'Web'];

const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Valores aceptados como aceptación explícita del aviso de protección de datos. */
const VALORES_ACEPTACION = ['on', 'true', '1', 'si', 'sí'];

/** Campo del formulario que registra la aceptación del aviso. */
const CAMPO_ACEPTACION = 'acepta_aviso';

/**
 * Indica si el valor recibido constituye una aceptación explícita del aviso
 * de protección de datos.
 * @param {unknown} valor Valor arbitrario recibido del formulario.
 * @returns {boolean} True cuando la aceptación es explícita.
 */
function esAceptacionValida(valor) {
  if (valor === true) {
    return true;
  }

  if (typeof valor !== 'string') {
    return false;
  }

  return VALORES_ACEPTACION.includes(valor.trim().toLowerCase());
}

/**
 * Normaliza un valor recibido del formulario a texto recortado.
 * @param {unknown} valor Valor arbitrario recibido.
 * @returns {string} Texto recortado, cadena vacía si no es texto.
 */
function normalizarTexto(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

/**
 * Valida los datos del formulario público de registro de reclamo.
 * @param {object} datos Datos recibidos del formulario.
 * @returns {{campo: string, mensaje: string}[]} Lista de errores por campo.
 */
function validarReclamoPublico(datos = {}) {
  const errores = [];

  const nombre = normalizarTexto(datos.nombre);
  if (!nombre) {
    errores.push({ campo: 'nombre', mensaje: 'El nombre es obligatorio.' });
  }

  const contacto = normalizarTexto(datos.contacto);
  if (!contacto) {
    errores.push({ campo: 'contacto', mensaje: 'El contacto es obligatorio.' });
  } else if (!PATRON_CORREO.test(contacto)) {
    errores.push({
      campo: 'contacto',
      mensaje: 'El contacto debe ser una dirección de correo electrónico válida.',
    });
  }

  const canal = normalizarTexto(datos.canal);
  if (!canal) {
    errores.push({ campo: 'canal', mensaje: 'El canal es obligatorio.' });
  } else if (!CANALES_VALIDOS.some((valido) => valido.toLowerCase() === canal.toLowerCase())) {
    errores.push({
      campo: 'canal',
      mensaje: `El canal debe ser uno de los siguientes: ${CANALES_VALIDOS.join(', ')}.`,
    });
  }

  const descripcion = normalizarTexto(datos.descripcion);
  if (!descripcion) {
    errores.push({ campo: 'descripcion', mensaje: 'La descripción es obligatoria.' });
  }

  // numero_pedido es opcional: solo se valida cuando viene informado.
  const numeroPedido = normalizarTexto(datos.numero_pedido);
  if (numeroPedido.length > 50) {
    errores.push({
      campo: 'numero_pedido',
      mensaje: 'El número de pedido no puede superar los 50 caracteres.',
    });
  }

  // El reclamo solo se registra cuando el cliente acepta de forma explícita
  // el aviso de protección de datos.
  if (!esAceptacionValida(datos[CAMPO_ACEPTACION])) {
    errores.push({
      campo: CAMPO_ACEPTACION,
      mensaje:
        'Debes aceptar el aviso de protección de datos para registrar tu reclamo.',
    });
  }

  return errores;
}

/**
 * Valida el texto de la respuesta formal al cliente.
 * @param {string} texto Texto de la respuesta.
 * @returns {{campo: string, mensaje: string}[]} Lista de errores por campo.
 */
function validarRespuesta(texto) {
  const errores = [];
  if (!normalizarTexto(texto)) {
    errores.push({ campo: 'respuesta', mensaje: 'La respuesta es obligatoria.' });
  }
  return errores;
}

module.exports = {
  CAMPO_ACEPTACION,
  CANALES_VALIDOS,
  VALORES_ACEPTACION,
  esAceptacionValida,
  normalizarTexto,
  validarReclamoPublico,
  validarRespuesta,
};
