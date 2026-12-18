# Spec Delta

## Purpose

Define the persistent relational model of the complaint management system so that complaints, their history, responses, alerts, users, roles, clients and origin channels are stored with the exact entity and field names required by the architecture contract.

## ADDED Requirements

### Requirement: Roles are stored with their name and description
The system SHALL persist roles in the entity ROL with exactly the fields id, nombre and descripcion, and SHALL NOT rename these entities or fields.

#### Scenario: Role row exposes the contract fields
- **WHEN** a role is persisted
- **THEN** the ROL row exposes id, nombre and descripcion with those exact names

### Requirement: Users are stored with their role, credentials and active flag
The system SHALL persist users in the entity USUARIO with exactly the fields id, rol_id, nombre_completo, correo_electronico, contrasena_hash and activo.

#### Scenario: User row exposes the contract fields
- **WHEN** a user is persisted
- **THEN** the USUARIO row exposes id, rol_id, nombre_completo, correo_electronico, contrasena_hash and activo with those exact names

### Requirement: Clients are stored with contact data and registration date
The system SHALL persist clients in the entity CLIENTE with exactly the fields id, nombre_completo, dato_contacto, tipo_contacto and fecha_registro.

#### Scenario: Client row exposes the contract fields
- **WHEN** a client is persisted
- **THEN** the CLIENTE row exposes id, nombre_completo, dato_contacto, tipo_contacto and fecha_registro with those exact names

### Requirement: Origin channels are stored with code and description
The system SHALL persist origin channels in the entity CANAL_ORIGEN with exactly the fields id, codigo and descripcion.

#### Scenario: Channel row exposes the contract fields
- **WHEN** an origin channel is persisted
- **THEN** the CANAL_ORIGEN row exposes id, codigo and descripcion with those exact names

### Requirement: Complaints are stored with the contract fields
The system SHALL persist complaints in the entity RECLAMO with exactly the fields id, codigo_unico, cliente_id, canal_id, ejecutivo_id, reclamo_asociado_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite and fecha_cierre.

#### Scenario: Complaint row exposes the contract fields
- **WHEN** a complaint is persisted
- **THEN** the RECLAMO row exposes codigo_unico, cliente_id, canal_id, ejecutivo_id, reclamo_asociado_id, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite and fecha_cierre with those exact names

### Requirement: State history is stored with the contract fields
The system SHALL persist state changes in the entity HISTORIAL_ESTADO with exactly the fields id, reclamo_id, usuario_id, estado_anterior, estado_nuevo, justificacion and fecha_hora.

#### Scenario: History row exposes the contract fields
- **WHEN** a state change is traced
- **THEN** the HISTORIAL_ESTADO row exposes reclamo_id, usuario_id, estado_anterior, estado_nuevo, justificacion and fecha_hora with those exact names

### Requirement: Formal responses are stored with the contract fields
The system SHALL persist formal responses in the entity RESPUESTA_RECLAMO with exactly the fields id, reclamo_id, usuario_id, texto_respuesta, fecha_envio and correo_notificado.

#### Scenario: Response row exposes the contract fields
- **WHEN** a formal response is recorded
- **THEN** the RESPUESTA_RECLAMO row exposes reclamo_id, usuario_id, texto_respuesta, fecha_envio and correo_notificado with those exact names

### Requirement: Deadline alerts are stored with the contract fields
The system SHALL persist deadline alerts in the entity ALERTA_PLAZO with exactly the fields id, reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion and atendida.

#### Scenario: Alert row exposes the contract fields
- **WHEN** a deadline alert is generated
- **THEN** the ALERTA_PLAZO row exposes reclamo_id, horas_transcurridas, tipo_alerta, fecha_generacion and atendida with those exact names

### Requirement: Entity relationships
The system SHALL persist the relationships USUARIO belongs to exactly one ROL, RECLAMO is registered by exactly one CLIENTE, RECLAMO is received via exactly one CANAL_ORIGEN, RECLAMO is optionally attended by one USUARIO, RECLAMO optionally associates to one RECLAMO, HISTORIAL_ESTADO traces exactly one RECLAMO and was made by exactly one USUARIO, RESPUESTA_RECLAMO corresponds to exactly one RECLAMO and was drafted by exactly one USUARIO, and ALERTA_PLAZO supervises exactly one RECLAMO.

#### Scenario: Assigned executive is optional
- **WHEN** a complaint is registered from the public form and no agent has picked it up yet
- **THEN** the complaint is saved with an empty ejecutivo_id and no USUARIO row is created for it

#### Scenario: Associated complaint points to its predecessor
- **WHEN** a complaint is detected as a repetition of an earlier complaint
- **THEN** its reclamo_asociado_id points to the id of the earlier RECLAMO row and no new client is created for the repeated complaint

### Requirement: Origin channels
The system SHALL store the origin channels Correo, WhatsApp and Web in CANAL_ORIGEN and SHALL assign each complaint exactly one of them at registration time.

#### Scenario: Channel catalog available for the form
- **WHEN** a client opens the complaint form
- **THEN** the available channels are exactly Correo, WhatsApp and Web, each stored in CANAL_ORIGEN with its codigo and descripcion
