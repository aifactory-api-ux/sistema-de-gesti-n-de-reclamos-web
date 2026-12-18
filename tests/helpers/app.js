/**
 * Utilidades de aplicación para las pruebas.
 *
 * Construyen la aplicación Express con la base en memoria, un reloj
 * controlable y una sesión iniciada por HTTP, de modo que las pruebas
 * ejerciten el mismo flujo que usa el equipo de atención: login, sesión
 * con cookie y peticiones autenticadas.
 */

const request = require('supertest');

const { createApp } = require('../../src/app');
const { MailerMemoria } = require('../../src/services/mailerMemoria');

// La aplicación exige un secreto de sesión al arrancar; en las pruebas se
// usa un valor local que nunca sale del entorno de pruebas.
process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'secreto-de-sesion-pruebas';

// Las pruebas se ejecutan sobre HTTP local: sin esta marca la cookie de
// sesión se emitiría con el atributo `Secure` y el cliente de pruebas no
// podría reenviarla.
process.env.NODE_ENV = 'test';

/**
 * Crea un reloj controlable para simular el paso del tiempo.
 * @param {Date|string} [instante] Momento inicial del reloj.
 * @returns {{now: Function, set: Function, avanzar: Function}} Reloj de pruebas.
 */
function createClock(instante = '2026-03-05T12:00:00Z') {
  let actual = new Date(instante);

  return {
    now: () => new Date(actual.getTime()),
    set: (fecha) => {
      actual = new Date(fecha);
    },
    avanzar: (horas) => {
      actual = new Date(actual.getTime() + horas * 60 * 60 * 1000);
    },
  };
}

/**
 * Crea la aplicación de pruebas con la base y el reloj indicados.
 *
 * El gestor de correo es el capturador en memoria, de modo que las
 * pruebas puedan verificar los mensajes enviados sin un servidor SMTP.
 * @param {{db: {query: Function}, clock: {now: Function}, mailer?: object}} deps Dependencias inyectadas.
 * @returns {import('express').Express} Aplicación Express lista para supertest.
 */
function createTestApp({ db, clock, mailer = new MailerMemoria() }) {
  return createApp({ db, clock, mailer });
}

/**
 * Inicia sesión y devuelve un agente que conserva la cookie de sesión.
 * @param {import('express').Express} app Aplicación de pruebas.
 * @param {{correo: string, contrasena: string}} credenciales Credenciales del usuario.
 * @returns {Promise<import('supertest').TestAgent>} Agente con la sesión iniciada.
 * @throws {Error} Cuando el login no es aceptado.
 */
async function iniciarSesion(app, { correo, contrasena }) {
  const agente = request.agent(app);
  const respuesta = await agente.post('/api/auth/login').send({ correo, contrasena });

  if (respuesta.status !== 200) {
    throw new Error(
      `No fue posible iniciar sesión con ${correo}: la respuesta fue ${respuesta.status}.`,
    );
  }

  return agente;
}

module.exports = { createClock, createTestApp, iniciarSesion };
