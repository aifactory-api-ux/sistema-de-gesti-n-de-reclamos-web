const test = require('node:test');
const assert = require('node:assert/strict');

const {
  LIMITE_HORAS_SLA,
  UMBRAL_ALERTA_HORAS,
  TIPO_ALERTA_PREVENTIVA,
  esNuevoOEnRevision,
  calcularFechaLimite,
  horasTranscurridas,
  horasRestantes,
  generarAlerta,
} = require('../src/domain/sla');

const REGISTRO = new Date('2026-03-05T08:00:00.000Z');

test('esNuevoOEnRevision identifica los estados abiertos', () => {
  assert.equal(esNuevoOEnRevision('Nuevo'), true);
  assert.equal(esNuevoOEnRevision('En revisión'), true);
  assert.equal(esNuevoOEnRevision('Respondido'), false);
  assert.equal(esNuevoOEnRevision('Cerrado'), false);
  assert.equal(esNuevoOEnRevision('Escalado'), false);
});

test('el límite de respuesta se calcula a 48 horas del registro', () => {
  const limite = calcularFechaLimite(REGISTRO);

  assert.equal(LIMITE_HORAS_SLA, 48);
  assert.equal(limite.toISOString(), '2026-03-07T08:00:00.000Z');
});

test('las horas transcurridas se cuentan desde el registro', () => {
  const ahora = new Date('2026-03-05T14:00:00.000Z');

  assert.equal(horasTranscurridas(REGISTRO, ahora), 6);
  assert.equal(horasTranscurridas(REGISTRO, new Date('2026-03-07T08:00:00.000Z')), 48);
});

test('el tiempo transcurrido solo se cuenta en Nuevo y En revisión', () => {
  const ahora = new Date('2026-03-05T14:00:00.000Z');

  assert.equal(horasTranscurridas(REGISTRO, ahora, 'Nuevo'), 6);
  assert.equal(horasTranscurridas(REGISTRO, ahora, 'En revisión'), 6);
  assert.equal(horasTranscurridas(REGISTRO, ahora, 'Respondido'), 0);
  assert.equal(horasTranscurridas(REGISTRO, ahora, 'Cerrado'), 0);
  assert.equal(horasTranscurridas(REGISTRO, ahora, 'Escalado'), 0);
});

test('las horas restantes se calculan contra la fecha límite', () => {
  assert.equal(horasRestantes(calcularFechaLimite(REGISTRO), new Date('2026-03-05T20:00:00.000Z')), 36);
});

test('las horas restantes son negativas cuando el reclamo está vencido', () => {
  const limite = calcularFechaLimite(REGISTRO);
  const horas = horasRestantes(limite, new Date('2026-03-09T08:00:00.000Z'));

  assert.equal(horas, -48);
});

test('la alerta preventiva se emite a las 36 horas', () => {
  assert.equal(UMBRAL_ALERTA_HORAS, 36);
  assert.deepEqual(generarAlerta(36), {
    horas_transcurridas: 36,
    tipo_alerta: TIPO_ALERTA_PREVENTIVA,
  });
});

test('la alerta preventiva no se emite por debajo de 36 horas', () => {
  assert.equal(generarAlerta(20), null);
  assert.equal(generarAlerta(35.99), null);
});
