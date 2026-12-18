/**
 * Pruebas del reporte de operaciones y de la exportación a Excel.
 *
 * Verifican las columnas del libro exportado, que exista una fila por reclamo
 * del rango, que el rango seleccionado se respete y que el contacto del
 * cliente (teléfono o correo) nunca aparezca en el archivo.
 */

const test = require('node:test');
const assert = require('node:assert/strict');

const ExcelJS = require('exceljs');
const request = require('supertest');

const { createTestDb, createUser, createComplaint } = require('./helpers/db');
const { createClock, createTestApp, iniciarSesion } = require('./helpers/app');

const CORREO_GERENTE = '[EMAIL_OCULTO]';
const CONTRASENA_GERENTE = 'secreto-gerente';
const CONTACTO = '[EMAIL_OCULTO]';

const COLUMNAS_ESPERADAS = [
  'Numero Reclamo',
  'Nombre Cliente',
  'Numero Pedido',
  'Descripcion',
  'Canal',
  'Estado',
  'Fecha Registro',
  'Fecha Limite',
  'Fecha Cierre',
  'Ejecutivo Asignado',
];

const HORA = 60 * 60 * 1000;

/**
 * Prepara la base en memoria con un gerente de operaciones.
 * @returns {Promise<{db: object, app: object, clock: object}>} Recursos de la prueba.
 */
async function preparar() {
  const db = await createTestDb();
  const clock = createClock('2026-03-20T12:00:00Z');
  const app = createTestApp({ db, clock });

  await createUser(db, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
    rol: 'Gerente de Operaciones',
    nombre: 'Gerente de prueba',
  });

  return { db, app, clock };
}

/**
 * Crea un reclamo con los datos indicados.
 * @param {object} db Adaptador de base de datos.
 * @param {object} datos Datos del reclamo.
 * @returns {Promise<object>} Reclamo creado.
 */
function reclamo(db, datos) {
  return createComplaint(db, { contacto: CONTACTO, ...datos });
}

/**
 * Exporta el reporte y devuelve el libro leído.
 * @param {import('express').Express} app Aplicación de pruebas.
 * @param {import('supertest').TestAgent} agente Agente con sesión iniciada.
 * @param {string} [consulta] Parámetros de rango de la consulta.
 * @returns {Promise<{respuesta: object, libro: object}>} Respuesta HTTP y libro leído.
 */
async function exportar(app, agente, consulta = '') {
  const respuesta = await agente
    .get(`/interno/reporte/exportar${consulta}`)
    .responseType('blob');

  const libro = new ExcelJS.Workbook();
  await libro.xlsx.load(Buffer.from(respuesta.body));

  return { respuesta, libro };
}

/**
 * Devuelve los encabezados de la hoja exportada.
 * @param {object} libro Libro Excel leído.
 * @returns {string[]} Encabezados de la primera fila.
 */
function encabezados(libro) {
  const hoja = libro.worksheets[0];
  return hoja.getRow(1).values.slice(1).map((valor) => String(valor ?? ''));
}

/**
 * Devuelve las filas de datos del libro exportado.
 * @param {object} libro Libro Excel leído.
 * @returns {object[][]} Filas de datos sin el encabezado.
 */
function filas(libro) {
  const hoja = libro.worksheets[0];
  const datos = [];

  hoja.eachRow((fila, numero) => {
    if (numero > 1) {
      datos.push(fila.values.slice(1));
    }
  });

  return datos;
}

test('el libro exportado contiene las columnas del reporte', async () => {
  const { db, app } = await preparar();
  await reclamo(db, { codigo: 'RC-0001' });

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const { respuesta, libro } = await exportar(app, agente);

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers['content-type'], /spreadsheetml\.sheet/);
  assert.match(respuesta.headers['content-disposition'], /reporte-reclamos-.*\.xlsx/);
  assert.deepEqual(encabezados(libro), COLUMNAS_ESPERADAS);
});

test('el libro exportado contiene exactamente una fila por reclamo del rango', async () => {
  const { db, app, clock } = await preparar();

  for (let numero = 1; numero <= 5; numero += 1) {
    await reclamo(db, {
      codigo: `RC-000${numero}`,
      fechaRegistro: new Date(clock.now().getTime() - numero * HORA).toISOString(),
    });
  }

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const { libro } = await exportar(app, agente);

  assert.equal(filas(libro).length, 5);
});

test('la exportación no incluye ningún dato de contacto del cliente', async () => {
  const { db, app } = await preparar();

  await reclamo(db, {
    codigo: 'RC-0001',
    nombre: 'Ana González',
    contacto: CONTACTO,
    descripcion: 'El pedido llegó con el producto dañado',
  });

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const { libro } = await exportar(app, agente);

  const encabezadosExportados = encabezados(libro).join(' ').toLowerCase();
  assert.doesNotMatch(encabezadosExportados, /contacto/);
  assert.doesNotMatch(encabezadosExportados, /telefono/);
  assert.doesNotMatch(encabezadosExportados, /correo/);

  for (const fila of filas(libro)) {
    for (const celda of fila) {
      assert.doesNotMatch(String(celda ?? ''), new RegExp(CONTACTO, 'i'));
    }
  }
});

test('la exportación respeta el rango de fechas seleccionado', async () => {
  const { db, app } = await preparar();

  await reclamo(db, {
    codigo: 'RC-0001',
    fechaRegistro: '2026-01-10T09:00:00Z',
  });
  await reclamo(db, {
    codigo: 'RC-0002',
    fechaRegistro: '2026-01-20T09:00:00Z',
  });
  await reclamo(db, {
    codigo: 'RC-0003',
    fechaRegistro: '2026-02-15T09:00:00Z',
  });

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const { libro } = await exportar(app, agente, '?desde=2026-01-01&hasta=2026-01-31');

  const codigos = filas(libro).map((fila) => fila[0]);
  assert.deepEqual(codigos.sort(), ['RC-0001', 'RC-0002']);
});

test('la exportación sin rango explícito cubre solo el último mes', async () => {
  const { db, app, clock } = await preparar();

  await reclamo(db, {
    codigo: 'RC-0001',
    fechaRegistro: new Date(clock.now().getTime() - 10 * HORA).toISOString(),
  });
  await reclamo(db, {
    codigo: 'RC-0002',
    fechaRegistro: new Date(clock.now().getTime() - 60 * 24 * HORA).toISOString(),
  });

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const { libro } = await exportar(app, agente);

  const codigos = filas(libro).map((fila) => fila[0]);
  assert.deepEqual(codigos, ['RC-0001']);
});

test('la exportación exige una sesión interna válida', async () => {
  const { app } = await preparar();

  const respuesta = await request(app).get('/interno/reporte/exportar');

  assert.equal(respuesta.status, 302);
  assert.match(respuesta.headers.location, /\/interno\/login/);
});

test('la página del reporte ofrece el enlace de exportación con el rango vigente', async () => {
  const { db, app } = await preparar();
  await reclamo(db, { codigo: 'RC-0001' });

  const agente = await iniciarSesion(app, {
    correo: CORREO_GERENTE,
    contrasena: CONTRASENA_GERENTE,
  });

  const respuesta = await agente.get('/interno/reporte');

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /href="\/interno\/reporte\/exportar\?desde=\d{4}-\d{2}-\d{2}&amp;hasta=\d{4}-\d{2}-\d{2}"/);
});
