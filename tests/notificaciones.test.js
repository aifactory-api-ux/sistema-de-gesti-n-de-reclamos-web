const test = require('node:test');
const assert = require('node:assert/strict');

const { MailerMemoria } = require('../src/services/mailerMemoria');
const { Mailer } = require('../src/services/mailer');
const {
  MOTIVOS,
  construirMensajeRespuesta,
  debeEnviarNotificacion,
  enviarNotificacionRespuesta,
  obtenerRegistroEntregas,
  limpiarRegistroEntregas,
} = require('../src/services/notificationService');
const { createTestDb, createUser, createComplaint } = require('./helpers/db');
const { createClock, createTestApp, iniciarSesion } = require('./helpers/app');

const CONTACTO = 'cliente@tienda.test';
const DESCRIPCION = 'El pedido llegó con el producto dañado';
const TEXTO_RESPUESTA = 'Reenviamos el producto por courier';

const RECLAMO_0007 = {
  codigo_unico: 'RC-0007',
  descripcion: DESCRIPCION,
  estado_actual: 'Respondido',
  dato_contacto: CONTACTO,
};

/**
 * Prepara la base de datos con un agente de atención y un reclamo listo
 * para ser respondido.
 * @param {{estado?: string}} [opciones] Estado inicial del reclamo.
 * @returns {Promise<{db: object, mailer: MailerMemoria, clock: object, agente: object}>} Recursos de la prueba.
 */
async function preparar(opciones = {}) {
  const db = await createTestDb();
  const mailer = new MailerMemoria();
  const clock = createClock();

  await createUser(db, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
    rol: 'Atención al Cliente',
    nombre: 'Agente de prueba',
  });

  await createComplaint(db, {
    codigo: 'RC-0007',
    nombre: 'Ana González',
    contacto: CONTACTO,
    tipoContacto: 'Correo',
    canal: 'Web',
    estado: opciones.estado || 'En revisión',
    descripcion: DESCRIPCION,
    numeroPedido: 'P-100',
    fechaRegistro: '2026-03-05T09:00:00Z',
  });

  const app = createTestApp({ db, clock, mailer });
  const agente = await iniciarSesion(app, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
  });

  return { db, mailer, clock, agente, app };
}

test('el gestor de correo en memoria expone destinatario, asunto y cuerpo', async () => {
  const mailer = new MailerMemoria();

  await mailer.send({
    to: CONTACTO,
    subject: 'Reclamo RC-0007 respondido',
    body: 'Contenido del mensaje',
  });

  assert.equal(mailer.enviados.length, 1);
  assert.equal(mailer.enviados[0].to, CONTACTO);
  assert.equal(mailer.enviados[0].subject, 'Reclamo RC-0007 respondido');
  assert.equal(mailer.enviados[0].body, 'Contenido del mensaje');
});

test('la interfaz de correo exige un envío completo', async () => {
  const mailer = new Mailer();

  await assert.rejects(
    () => mailer.send({ to: CONTACTO, subject: 'Asunto', body: 'Cuerpo' }),
    /debe implementar el método send/,
  );
});

test('solo la respuesta formal y el cambio a Respondido notifican al cliente', () => {
  assert.equal(debeEnviarNotificacion(MOTIVOS.RESPUESTA_FORMAL), true);
  assert.equal(debeEnviarNotificacion(MOTIVOS.CAMBIO_ESTADO_RESPONDIDO), true);

  assert.equal(debeEnviarNotificacion(MOTIVOS.LECTURA), false);
  assert.equal(debeEnviarNotificacion(MOTIVOS.LISTADO), false);
  assert.equal(debeEnviarNotificacion(MOTIVOS.EXPORTACION), false);
  assert.equal(debeEnviarNotificacion(MOTIVOS.CAMBIO_ESTADO_INTERNO), false);
  assert.equal(debeEnviarNotificacion(MOTIVOS.COMENTARIO_INTERNO), false);
});

test('el mensaje incluye el código, la descripción, la respuesta y el estado', () => {
  const mensaje = construirMensajeRespuesta(RECLAMO_0007, { texto_respuesta: TEXTO_RESPUESTA });

  assert.equal(mensaje.to, CONTACTO);
  assert.match(mensaje.subject, /RC-0007/);
  assert.match(mensaje.body, /RC-0007/);
  assert.match(mensaje.body, /El pedido llegó con el producto dañado/);
  assert.match(mensaje.body, /Reenviamos el producto por courier/);
  assert.match(mensaje.body, /Respondido/);
});

test('el correo se envía al cliente cuando el reclamo pasa a Respondido', async () => {
  const { db, mailer, agente } = await preparar();

  const respuesta = await agente
    .post('/api/reclamos/RC-0007/respuestas')
    .send({ respuesta: TEXTO_RESPUESTA });

  assert.equal(respuesta.status, 201);
  assert.equal(mailer.enviados.length, 1);

  const enviado = mailer.enviados[0];
  assert.equal(enviado.to, CONTACTO);
  assert.match(enviado.subject, /RC-0007/);
  assert.match(enviado.body, /RC-0007/);
  assert.match(enviado.body, /El pedido llegó con el producto dañado/);
  assert.match(enviado.body, /Reenviamos el producto por courier/);
  assert.match(enviado.body, /Respondido/);

  const reclamo = await db.query('SELECT estado_actual FROM RECLAMO WHERE codigo_unico = $1', [
    'RC-0007',
  ]);
  assert.equal(reclamo.rows[0].estado_actual, 'Respondido');
});

test('la entrega exitosa queda registrada como notificada en la respuesta', async () => {
  const { db, mailer, agente } = await preparar();

  await agente.post('/api/reclamos/RC-0007/respuestas').send({ respuesta: TEXTO_RESPUESTA });

  const respuestas = await db.query(
    'SELECT correo_notificado, fecha_envio FROM RESPUESTA_RECLAMO WHERE reclamo_id = (SELECT id FROM RECLAMO WHERE codigo_unico = $1)',
    ['RC-0007'],
  );

  assert.equal(respuestas.rows.length, 1);
  assert.equal(respuestas.rows[0].correo_notificado, true);
  assert.ok(respuestas.rows[0].fecha_envio);

  const entregas = obtenerRegistroEntregas();
  const ultima = entregas[entregas.length - 1];
  assert.equal(ultima.estado, 'enviado');
  assert.equal(ultima.enviado, true);
  assert.equal(mailer.enviados.length, 1);
});

test('el cambio de estado a Respondido también notifica al cliente', async () => {
  const { mailer, agente } = await preparar();

  const respuesta = await agente
    .post('/api/reclamos/RC-0007/estado')
    .send({ estado: 'Respondido', justificacion: 'Reenviamos el producto por courier' });

  assert.equal(respuesta.status, 200);
  assert.equal(mailer.enviados.length, 1);
  assert.equal(mailer.enviados[0].to, CONTACTO);
  assert.match(mailer.enviados[0].body, /RC-0007/);
  assert.match(mailer.enviados[0].body, /Respondido/);
});

test('un cambio de estado interno no notifica al cliente', async () => {
  const { mailer, agente } = await preparar({ estado: 'Respondido' });

  const respuesta = await agente
    .post('/api/reclamos/RC-0007/estado')
    .send({ estado: 'Escalado', justificacion: 'Caso complejo' });

  assert.equal(respuesta.status, 200);
  assert.equal(mailer.enviados.length, 0);
});

test('la lectura y el listado de reclamos no generan mensajes', async () => {
  const { mailer, agente } = await preparar();

  const detalle = await agente.get('/api/reclamos/RC-0007');
  assert.equal(detalle.status, 200);

  const listado = await agente.get('/api/reclamos');
  assert.equal(listado.status, 200);

  assert.equal(mailer.enviados.length, 0);
});

test('la exportación del reporte no genera mensajes', async () => {
  const mailer = new MailerMemoria();
  const resultado = await enviarNotificacionRespuesta({
    mailer,
    reclamo: { id: 7, ...RECLAMO_0007 },
    motivo: MOTIVOS.EXPORTACION,
  });

  assert.equal(resultado.enviado, false);
  assert.equal(resultado.estado, 'no aplica');
  assert.equal(mailer.enviados.length, 0);
});

test('un envío fallido queda registrado y se informa al agente', async () => {
  const db = await createTestDb();
  const clock = createClock();
  const mailerConFallo = {
    enviados: [],
    async send() {
      throw new Error('conexión rechazada por el servidor de correo');
    },
  };

  await createUser(db, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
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

  limpiarRegistroEntregas();

  const app = createTestApp({ db, clock, mailer: mailerConFallo });
  const agente = await iniciarSesion(app, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
  });

  const respuesta = await agente
    .post('/api/reclamos/RC-0007/respuestas')
    .send({ respuesta: TEXTO_RESPUESTA });

  assert.equal(respuesta.status, 201);
  assert.match(respuesta.body.mensaje, /No fue posible enviar el correo al cliente/);
  assert.equal(respuesta.body.notificacion.enviada, false);
  assert.equal(respuesta.body.notificacion.estado, 'fallido');

  const respuestas = await db.query(
    'SELECT correo_notificado FROM RESPUESTA_RECLAMO WHERE reclamo_id = (SELECT id FROM RECLAMO WHERE codigo_unico = $1)',
    ['RC-0007'],
  );
  assert.equal(respuestas.rows[0].correo_notificado, false);

  const entregas = obtenerRegistroEntregas();
  const ultima = entregas[entregas.length - 1];
  assert.equal(ultima.estado, 'fallido');
  assert.equal(ultima.enviado, false);
  assert.match(ultima.detalle, /conexión rechazada/);

  limpiarRegistroEntregas();
});

test('el detalle del reclamo muestra el error de envío al agente', async () => {
  const db = await createTestDb();
  const clock = createClock();
  const mailerConFallo = {
    async send() {
      throw new Error('servidor de correo no disponible');
    },
  };

  await createUser(db, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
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

  const app = createTestApp({ db, clock, mailer: mailerConFallo });
  const agente = await iniciarSesion(app, {
    correo: 'agente@tienda.test',
    contrasena: 'secreto-agente',
  });

  const respuesta = await agente
    .post('/interno/reclamos/RC-0007/respuestas')
    .send({ respuesta: TEXTO_RESPUESTA });

  assert.equal(respuesta.status, 200);
  assert.match(respuesta.text, /No fue posible enviar el correo al cliente/);

  limpiarRegistroEntregas();
});
