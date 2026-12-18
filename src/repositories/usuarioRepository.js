/**
 * Repositorio de usuarios del panel interno.
 *
 * Las consultas incluyen siempre el nombre del rol leído desde la tabla
 * `ROL`, de modo que los permisos se resuelven contra la base de datos y
 * no contra el contenido del token.
 */

const SELECT_USUARIO = `
  SELECT u.id,
         u.rol_id,
         u.nombre_completo,
         u.correo_electronico,
         u.contrasena_hash,
         u.activo,
         r.nombre AS rol
    FROM USUARIO u
    JOIN ROL r ON r.id = u.rol_id
`;

/**
 * Busca un usuario por su correo electrónico.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {string} correo Correo electrónico del usuario.
 * @returns {Promise<object|null>} Usuario encontrado o null.
 */
async function findUserByEmail(db, correo) {
  const { rows } = await db.query(
    `${SELECT_USUARIO} WHERE lower(u.correo_electronico) = lower($1)`,
    [correo],
  );
  return rows[0] || null;
}

/**
 * Busca un usuario por su identificador.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @param {number} id Identificador del usuario.
 * @returns {Promise<object|null>} Usuario encontrado o null.
 */
async function findUserById(db, id) {
  const { rows } = await db.query(`${SELECT_USUARIO} WHERE u.id = $1`, [id]);
  return rows[0] || null;
}

/**
 * Lista los usuarios con su rol.
 * @param {{query: Function}} db Adaptador de base de datos.
 * @returns {Promise<object[]>} Usuarios registrados.
 */
async function listUsers(db) {
  const { rows } = await db.query(`${SELECT_USUARIO} ORDER BY u.id`);
  return rows;
}

module.exports = { findUserByEmail, findUserById, listUsers };
