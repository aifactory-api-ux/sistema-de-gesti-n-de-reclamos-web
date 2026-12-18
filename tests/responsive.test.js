const test = require('node:test');
const assert = require('node:assert/strict');

const request = require('supertest');

const { createTestDb, createUser, createComplaint } = require('./helpers/db');
const { createClock, createTestApp, iniciarSesion } = require('./helpers/app');

const CORREO_AGENTE = '[EMAIL_OCULTO]';
const CONTRASENA_AGENTE = 'secreto-agente';
const CONTACTO = '[EMAIL_OCULTO]';
const DESCRIPCION = 'El pedido llegó con el producto dañado';

/** Gestor de correo que siempre falla, para verificar el aviso al agente. */
const mailerConFallo = {
  /**
   * Simula un fallo del proveedor de correo.
   * @returns {Promise<never>} Promesa que siempre se rechaza.
   */
  send: () => Promise.reject(new Error('el proveedor de correo no está disponible')),
};

/**
 * Prepara la base de datos con un agente de atención y un reclamo abierto.
 * @returns {Promise<{db: object, clock: object}>} Recursos de la prueba.
 */
async function preparar() {
  const db = await createTestDb();
  const clock = createClock();

  await createUser(db, {
    correo: CORREO_AGENTE,
    contrasena: CONTRASENA_AGENTE,
    rol: 'Atención al Cliente',
    nombre: 'Agente de prueba',
  });

  await createComplaint(db, {
    codigo: 'RC-0007',
    nombre: 'Ana González',
    contacto: CONTACTO,
    tipoContacto: 'Correo',
    canal: 'Web',
    estado: 'En revisión',
    descripcion: DESCRIPCION,
    numeroPedido: 'P-100',
    fechaRegistro: '2026-03-05T09:00:00Z',
  });

  return { db, clock };
}

test('la hoja de estilos se sirve con las reglas responsivas y el aviso de SLA', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock });

  const respuesta = await request(app).get('/css/styles.css');

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.headers['content-type'], /text\/css/);
  assert.match(respuesta.text, /@media \(min-width: 768px\)/);
  assert.match(respuesta.text, /\.aviso-sla/);
  assert.match(respuesta.text, /width: 100%/);
});

test('cada página renderizada carga la hoja de estilos y declara la vista móvil', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock });
  const agente = await iniciarSesion(app, {
    correo: CORREO_AGENTE,
    contrasena: CONTRASENA_AGENTE,
  });

  const paginas = [
    await request(app).get('/reclamos'),
    await agente.get('/interno/reclamos'),
    await agente.get('/interno/reclamos/RC-0007'),
    await agente.get('/interno/reporte'),
  ];

  for (const pagina of paginas) {
    assert.equal(pagina.status, 200);
    assert.match(pagina.text, /<meta name="viewport" content="width=device-width, initial-scale=1">/);
    assert.match(pagina.text, /<link rel="stylesheet" href="\/css\/styles\.css">/);
  }
});

test('el formulario público expone los campos obligatorios y el control de envío', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock });

  const respuesta = await request(app).get('/reclamos');

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /name="nombre"/);
  assert.match(respuesta.text, /name="contacto"/);
  assert.match(respuesta.text, /name="canal"/);
  assert.match(respuesta.text, /name="descripcion"/);
  assert.match(respuesta.text, /<button[^>]*type="submit"/);
});

test('un envío inválido muestra junto al campo el mensaje que lo identifica', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock });

  const respuesta = await request(app).post('/reclamos').send({
    nombre: 'Ana González',
    contacto: CONTACTO,
    canal: 'Web',
    descripcion: '',
  });

  assert.equal(respuesta.status, 400);
  assert.match(respuesta.text, /La descripción es obligatoria\./);
  assert.match(respuesta.text, /id="error-descripcion"/);
  assert.match(respuesta.text, /name="descripcion"/);
});

test('un envío válido registra el reclamo y muestra el código único', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock });

  const respuesta = await request(app).post('/reclamos').send({
    nombre: 'Ana González',
    contacto: CONTACTO,
    canal: 'Web',
    descripcion: DESCRIPCION,
  });

  assert.equal(respuesta.status, 201);
  assert.match(respuesta.text, /RC-0001/);
});

test('la bandeja destaca los reclamos que incumplen el límite de SLA', async () => {
  const { db, clock } = await preparar();

  await createComplaint(db, {
    codigo: 'RC-0012',
    nombre: 'Luis Pérez',
    contacto: CONTACTO,
    tipoContacto: 'Correo',
    canal: 'Correo',
    estado: 'Nuevo',
    descripcion: 'El pedido nunca llegó',
    numeroPedido: 'P-200',
    fechaRegistro: '2026-03-03T00:00:00Z',
  });

  const app = createTestApp({ db, clock });
  const agente = await iniciarSesion(app, {
    correo: CORREO_AGENTE,
    contrasena: CONTRASENA_AGENTE,
  });

  const respuesta = await agente.get('/interno/reclamos');

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /aviso-sla/);
  assert.match(respuesta.text, /RC-0012/);
});

test('una notificación fallida muestra un mensaje específico al agente en la bandeja', async () => {
  const { db, clock } = await preparar();
  const app = createTestApp({ db, clock, mailer: mailerConFallo });
  const agente = await iniciarSesion(app, {
    correo: CORREO_AGENTE,
    contrasena: CONTRASENA_AGENTE,
  });

  const respuesta = await agente
    .post('/interno/reclamos/RC-0007/respuestas')
    .send({ respuesta: 'Reenviamos el producto por courier' });

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /No fue posible enviar el correo al cliente/);

  const bandeja = await agente.get('/interno/reclamos');

  assert.equal(bandeja.status, 200);
  assert.match(bandeja.text, /id="aviso-entrega"/);
  assert.match(bandeja.text, /No fue posible enviar el correo al cliente/);
});
