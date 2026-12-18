-- Esquema de la aplicación de gestión de reclamos.
-- Los nombres de las tablas y de las columnas corresponden al contrato de
-- arquitectura y no deben renombrarse.

CREATE TABLE IF NOT EXISTS ROL (
  id SERIAL PRIMARY KEY,
  nombre VARCHAR(60) NOT NULL UNIQUE,
  descripcion VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS USUARIO (
  id SERIAL PRIMARY KEY,
  rol_id INTEGER NOT NULL REFERENCES ROL (id),
  nombre_completo VARCHAR(120) NOT NULL,
  correo_electronico VARCHAR(160) NOT NULL UNIQUE,
  contrasena_hash VARCHAR(255) NOT NULL,
  activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS CLIENTE (
  id SERIAL PRIMARY KEY,
  nombre_completo VARCHAR(120) NOT NULL,
  dato_contacto VARCHAR(160) NOT NULL,
  tipo_contacto VARCHAR(30) NOT NULL,
  fecha_registro TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS CANAL_ORIGEN (
  id SERIAL PRIMARY KEY,
  codigo VARCHAR(30) NOT NULL UNIQUE,
  descripcion VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS RECLAMO (
  id SERIAL PRIMARY KEY,
  codigo_unico VARCHAR(20) NOT NULL UNIQUE,
  cliente_id INTEGER NOT NULL REFERENCES CLIENTE (id),
  canal_id INTEGER NOT NULL REFERENCES CANAL_ORIGEN (id),
  ejecutivo_id INTEGER REFERENCES USUARIO (id),
  reclamo_asociado_id INTEGER REFERENCES RECLAMO (id),
  numero_pedido VARCHAR(50),
  descripcion TEXT NOT NULL,
  estado_actual VARCHAR(30) NOT NULL,
  fecha_registro TIMESTAMP NOT NULL,
  fecha_limite TIMESTAMP NOT NULL,
  fecha_cierre TIMESTAMP
);

CREATE TABLE IF NOT EXISTS HISTORIAL_ESTADO (
  id SERIAL PRIMARY KEY,
  reclamo_id INTEGER NOT NULL REFERENCES RECLAMO (id),
  -- Nulo en los ingresos realizados por el formulario público, que no
  -- identifican a un usuario del equipo de atención.
  usuario_id INTEGER REFERENCES USUARIO (id),
  estado_anterior VARCHAR(30),
  estado_nuevo VARCHAR(30) NOT NULL,
  justificacion VARCHAR(255),
  fecha_hora TIMESTAMP NOT NULL
);

CREATE TABLE IF NOT EXISTS RESPUESTA_RECLAMO (
  id SERIAL PRIMARY KEY,
  reclamo_id INTEGER NOT NULL REFERENCES RECLAMO (id),
  usuario_id INTEGER NOT NULL REFERENCES USUARIO (id),
  texto_respuesta TEXT NOT NULL,
  fecha_envio TIMESTAMP NOT NULL,
  correo_notificado BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS ALERTA_PLAZO (
  id SERIAL PRIMARY KEY,
  reclamo_id INTEGER NOT NULL REFERENCES RECLAMO (id),
  horas_transcurridas NUMERIC(6, 2) NOT NULL,
  tipo_alerta VARCHAR(30) NOT NULL,
  fecha_generacion TIMESTAMP NOT NULL,
  atendida BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO ROL (nombre, descripcion) VALUES
  ('Atención al Cliente', 'Agentes que atienden y responden los reclamos.'),
  ('Jefa de Servicio', 'Responsable de escalados y cierres definitivos.'),
  ('Gerente de Operaciones', 'Consulta reportes y métricas de la tienda.')
ON CONFLICT DO NOTHING;

INSERT INTO CANAL_ORIGEN (codigo, descripcion) VALUES
  ('Correo', 'Reclamo recibido por correo electrónico.'),
  ('WhatsApp', 'Reclamo recibido por mensaje de WhatsApp.'),
  ('Web', 'Reclamo registrado desde el formulario web público.')
ON CONFLICT DO NOTHING;
