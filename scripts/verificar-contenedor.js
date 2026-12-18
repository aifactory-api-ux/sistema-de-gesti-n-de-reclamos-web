/**
 * Verificación estática de la entrega containerizada.
 *
 * El ambiente de entrega no cuenta con un demonio de Docker, por lo que el
 * `Dockerfile` y el `docker-compose.yml` no se construyen ni se levantan acá.
 * En su lugar, este script comprueba de forma estática que:
 *   - el `docker-compose.yml` sea YAML válido y declare los servicios y las
 *     variables de base de datos esperadas;
 *   - el `Dockerfile` instale dependencias, expona el puerto 3000, ejecute las
 *     migraciones al arrancar y levante la aplicación con `node src/server.js`;
 *   - todas las rutas fuente de las instrucciones `COPY` existan en el
 *     repositorio y no estén excluidas por el `.dockerignore`.
 *
 * El script termina con código 0 cuando todas las comprobaciones pasan.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const RAIZ_REPOSITORIO = path.resolve(__dirname, '..');
const RUTA_DOCKERFILE = path.join(RAIZ_REPOSITORIO, 'Dockerfile');
const RUTA_COMPOSE = path.join(RAIZ_REPOSITORIO, 'docker-compose.yml');
const RUTA_DOCKERIGNORE = path.join(RAIZ_REPOSITORIO, '.dockerignore');

const PUERTO_APLICACION = 3000;
const PUERTO_SMTP = 1025;

/** Errores detectados durante la verificación. */
const errores = [];

/**
 * Registra un error de verificación.
 * @param {string} mensaje Descripción del problema encontrado.
 */
function reportar(mensaje) {
  errores.push(mensaje);
}

/**
 * Indica si una ruta del repositorio existe.
 * @param {string} rutaRelativa Ruta relativa a la raíz del repositorio.
 * @returns {boolean} True cuando la ruta existe en el repositorio.
 */
function existeEnRepositorio(rutaRelativa) {
  return fs.existsSync(path.join(RAIZ_REPOSITORIO, rutaRelativa));
}

/**
 * Convierte un patrón de `.dockerignore` en una expresión regular.
 * @param {string} patron Patrón original.
 * @returns {RegExp|null} Expresión regular equivalente o null si no aplica.
 */
function patronAExpresion(patron) {
  const limpio = patron.replace(/^\/+|\/+$/g, '');
  if (limpio === '') {
    return null;
  }
  const cuerpo = limpio
    .split('/')
    .map((segmento) => {
      if (segmento === '**') {
        return '.*';
      }
      return segmento.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*');
    })
    .join('/');
  return new RegExp(`^${cuerpo}(/.*)?$`);
}

/**
 * Carga las reglas de exclusión del `.dockerignore`.
 * @returns {Array<{patron: string, expresion: RegExp}>} Reglas aplicables.
 */
function leerReglasDockerignore() {
  if (!fs.existsSync(RUTA_DOCKERIGNORE)) {
    reportar('No existe el archivo .dockerignore en la raíz del repositorio.');
    return [];
  }
  const reglas = [];
  const lineas = fs.readFileSync(RUTA_DOCKERIGNORE, 'utf8').split('\n');
  for (const linea of lineas) {
    const texto = linea.trim();
    if (texto === '' || texto.startsWith('#')) {
      continue;
    }
    const negacion = texto.startsWith('!');
    const patron = negacion ? texto.slice(1) : texto;
    const expresion = patronAExpresion(patron);
    if (expresion) {
      reglas.push({ patron: texto, expresion });
    }
  }
  return reglas;
}

/**
 * Extrae las instrucciones `COPY` del `Dockerfile`.
 * @param {string} contenido Contenido completo del `Dockerfile`.
 * @returns {Array<{destino: string, fuentes: string[], desdeEtapa: boolean}>} Instrucciones.
 */
function extraerInstruccionesCopy(contenido) {
  const lineas = contenido.split('\n');
  const instrucciones = [];
  let actual = null;

  for (const linea of lineas) {
    const texto = linea.trim();
    if (actual) {
      actual.texto += ` ${texto.replace(/\\$/, '').trim()}`;
      if (!texto.endsWith('\\')) {
        instrucciones.push(actual);
        actual = null;
      }
      continue;
    }
    if (/^COPY\s/i.test(texto)) {
      const continua = texto.endsWith('\\');
      actual = {
        texto: continua ? texto.replace(/\\$/, '').trim() : texto,
        desdeEtapa: /--from=/i.test(texto),
      };
      if (!continua) {
        instrucciones.push(actual);
        actual = null;
      }
    }
  }

  if (actual) {
    instrucciones.push(actual);
  }

  return instrucciones.map((instruccion) => {
    const partes = instruccion.texto
      .replace(/^COPY\s/i, '')
      .split(/\s+/)
      .filter((parte) => parte !== '' && !parte.startsWith('--'));
    const destino = partes.length > 0 ? partes[partes.length - 1] : '';
    const fuentes = partes.slice(0, -1);
    return { destino, fuentes, desdeEtapa: instruccion.desdeEtapa };
  });
}

/**
 * Verifica el `Dockerfile`: puerto expuesto, migraciones y comando de arranque.
 */
function verificarDockerfile() {
  if (!fs.existsSync(RUTA_DOCKERFILE)) {
    reportar('No existe el archivo Dockerfile en la raíz del repositorio.');
    return;
  }
  const contenido = fs.readFileSync(RUTA_DOCKERFILE, 'utf8');

  if (!new RegExp(`^EXPOSE\\s+.*${PUERTO_APLICACION}`, 'im').test(contenido)) {
    reportar(`El Dockerfile no expone el puerto ${PUERTO_APLICACION}.`);
  }
  if (!/npm\s+(run\s+)?migrate|node\s+src\/db\/migrate\.js/i.test(contenido)) {
    reportar('El Dockerfile no ejecuta las migraciones de la base de datos al arrancar.');
  }
  if (!/node\s+src\/server\.js/.test(contenido)) {
    reportar('El Dockerfile no arranca la aplicación con "node src/server.js".');
  }
  if (!/^FROM\s+node:20/im.test(contenido)) {
    reportar('El Dockerfile no usa una imagen base de Node.js 20.');
  }
  if (!/npm\s+ci/i.test(contenido)) {
    reportar('El Dockerfile no instala las dependencias de forma reproducible con "npm ci".');
  }

  const reglas = leerReglasDockerignore();
  const copias = extraerInstruccionesCopy(contenido);
  if (copias.length === 0) {
    reportar('El Dockerfile no contiene ninguna instrucción COPY.');
  }

  for (const copia of copias) {
    if (copia.desdeEtapa) {
      continue;
    }
    for (const fuente of copia.fuentes) {
      const origen = fuente.replace(/^\.\//, '');
      if (!existeEnRepositorio(origen)) {
        reportar(`La ruta fuente "${fuente}" de una instrucción COPY no existe en el repositorio.`);
        continue;
      }
      const excluida = reglas.find(
        (regla) => !regla.patron.startsWith('!') && regla.expresion.test(origen),
      );
      if (excluida) {
        reportar(
          `La ruta fuente "${fuente}" de una instrucción COPY está excluida por .dockerignore ("${excluida.patron}").`,
        );
      }
    }
  }
}

/**
 * Verifica el `docker-compose.yml`: servicios, variables y puerto publicado.
 */
function verificarCompose() {
  if (!fs.existsSync(RUTA_COMPOSE)) {
    reportar('No existe el archivo docker-compose.yml en la raíz del repositorio.');
    return;
  }

  let documento;
  try {
    documento = yaml.load(fs.readFileSync(RUTA_COMPOSE, 'utf8'));
  } catch (error) {
    reportar(`El archivo docker-compose.yml no es YAML válido: ${error.message}`);
    return;
  }

  if (!documento || typeof documento !== 'object' || !documento.services) {
    reportar('El archivo docker-compose.yml no declara la sección "services".');
    return;
  }

  const servicios = documento.services;
  const app = servicios.app;
  const postgres = servicios.postgres;
  const maildev = servicios.maildev;

  if (!app) {
    reportar('El archivo docker-compose.yml no declara el servicio "app".');
  } else {
    if (!app.build) {
      reportar('El servicio "app" no declara el campo "build".');
    } else {
      const contexto = typeof app.build === 'string' ? app.build : app.build.context;
      const dockerfile = typeof app.build === 'object' && app.build ? app.build.dockerfile : undefined;
      if (contexto !== '.') {
        reportar('El servicio "app" no se construye desde el contexto "." de la raíz del repositorio.');
      }
      if (dockerfile && dockerfile !== 'Dockerfile') {
        reportar('El servicio "app" no se construye desde el Dockerfile de la raíz del repositorio.');
      }
    }

    const entorno = app.environment || {};
    const variablesEsperadas = ['PGHOST', 'PGPORT', 'PGDATABASE', 'PGUSER', 'PGPASSWORD'];
    for (const variable of variablesEsperadas) {
      if (!Object.prototype.hasOwnProperty.call(entorno, variable)) {
        reportar(`El servicio "app" no declara la variable de base de datos ${variable}.`);
      }
    }
    if (entorno.PGHOST && entorno.PGHOST !== 'postgres') {
      reportar('La variable PGHOST del servicio "app" no apunta al servicio "postgres".');
    }
    if (!app.depends_on || !app.depends_on.postgres) {
      reportar('El servicio "app" no depende del servicio "postgres".');
    }

    const puertosPublicados = (app.ports || []).map((puerto) => String(puerto));
    const publicaElPuerto = puertosPublicados.some((puerto) => {
      const [host] = puerto.split(':');
      return Number(host) === PUERTO_APLICACION;
    });
    if (!publicaElPuerto) {
      reportar(`El servicio "app" no publica el puerto ${PUERTO_APLICACION} en el host.`);
    }
  }

  if (!postgres) {
    reportar('El archivo docker-compose.yml no declara el servicio "postgres".');
  } else {
    if (!postgres.healthcheck || !postgres.healthcheck.test) {
      reportar('El servicio "postgres" no declara un healthcheck.');
    }
    if (!postgres.environment || !postgres.environment.POSTGRES_DB) {
      reportar('El servicio "postgres" no declara la variable POSTGRES_DB.');
    }
  }

  if (!maildev) {
    reportar('El archivo docker-compose.yml no declara el servicio "maildev" para el correo.');
  } else {
    const puertosMaildev = (maildev.ports || []).map((puerto) => String(puerto));
    if (!puertosMaildev.some((puerto) => puerto.split(':')[0] === String(PUERTO_SMTP))) {
      reportar(`El servicio "maildev" no publica el puerto SMTP ${PUERTO_SMTP}.`);
    }
  }
}

verificarDockerfile();
verificarCompose();

if (errores.length > 0) {
  console.error('La verificación estática del contenedor falló:');
  for (const error of errores) {
    console.error(` - ${error}`);
  }
  process.exit(1);
}

console.log('Verificación estática del contenedor correcta: Dockerfile y docker-compose.yml consistentes.');
