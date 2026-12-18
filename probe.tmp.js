const { newDb } = require('pg-mem');
const fs = require('fs');
const db = newDb({ autoCreateForeignKeyIndices: true });
const schema = fs.readFileSync('/workspace/2eeaaa31-53d6-4372-8fde-bc37fa826799/src/db/schema.sql', 'utf8');
db.public.none(schema);
const { Pool } = db.adapters.createPg();
const pool = new Pool();
(async () => {
  const c = await pool.query('SELECT id, codigo FROM CANAL_ORIGEN');
  console.log(c.rows);
  const ins = await pool.query(
    "INSERT INTO CLIENTE (nombre_completo, dato_contacto, tipo_contacto, fecha_registro) VALUES ($1,$2,$3,$4) RETURNING id",
    ['Ana', 'ana@example.com', 'Correo', new Date('2026-03-05T10:15:00Z')]
  );
  console.log(ins.rows, typeof ins.rows[0].id);
  const rec = await pool.query(
    'INSERT INTO RECLAMO (codigo_unico, cliente_id, canal_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, codigo_unico',
    ['RC-0001', ins.rows[0].id, c.rows[2].id, 'P-100', 'desc', 'Nuevo', new Date(), new Date()]
  );
  console.log(rec.rows);
  const h = await pool.query(
    'INSERT INTO HISTORIAL_ESTADO (reclamo_id, usuario_id, estado_anterior, estado_nuevo, justificacion, fecha_hora) VALUES ($1,NULL,NULL,$2,$3,$4) RETURNING id',
    [rec.rows[0].id, 'Nuevo', 'Registro público', new Date()]
  );
  console.log(h.rows);
  const dup = await pool.query(
    "INSERT INTO RECLAMO (codigo_unico, cliente_id, canal_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
    ['RC-0001', ins.rows[0].id, c.rows[2].id, 'P-100', 'desc', 'Nuevo', new Date(), new Date()]
  ).then(() => 'ok', (e) => [e.code, e.message]);
  console.log('dup:', dup);
  const upd = await pool.query("UPDATE RECLAMO SET fecha_registro = $2 WHERE id = $1", [rec.rows[0].id, new Date(Date.now() - 3 * 86400000)]);
  console.log(upd.rowCount);
  const sel = await pool.query('SELECT * FROM RECLAMO');
  console.log(sel.rows[0]);
  const ts = await pool.query('SELECT fecha_registro FROM RECLAMO WHERE id=$1', [rec.rows[0].id]);
  console.log(ts.rows[0], ts.rows[0].fecha_registro instanceof Date);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
