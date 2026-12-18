# Spec Delta

## Purpose

Define how a store client registers a complaint from the public web form, including mandatory fields, validation errors, the unique complaint code, the initial state, the registration audit entry and the automatic detection of repeated complaints.

## ADDED Requirements

### Requirement: Public complaint form with mandatory fields
The system SHALL provide a public complaint form, without login, that collects nombre, contacto, canal and descripcion as mandatory fields, and numero_pedido as an optional field. The canal values offered SHALL be Correo, WhatsApp and Web.

#### Scenario: Successful registration with all mandatory fields
- **WHEN** a client submits the form with nombre "Ana González", contacto "ana@example.cl", canal "Web" and descripcion "El pedido llegó con el producto dañado"
- **THEN** the system stores the complaint, shows a confirmation message containing the unique complaint identifier and leaves the complaint in state 'Nuevo'

#### Scenario: Order number is optional
- **WHEN** a client submits the form with nombre, contacto, canal and descripcion but leaves numero_pedido empty
- **THEN** the complaint is registered successfully and its numero_pedido is empty

#### Scenario: Mandatory fields are enforced
- **WHEN** a client submits the form with descripcion empty
- **THEN** the system rejects the submission and shows a specific error message stating that descripcion is required

#### Scenario: Contact is required
- **WHEN** a client submits the form with contacto empty
- **THEN** the system rejects the submission and shows a specific error message stating that contacto is required

#### Scenario: Channel is required
- **WHEN** a client submits the form with canal empty
- **THEN** the system rejects the submission and shows a specific error message stating that canal is required

#### Scenario: Name is required
- **WHEN** a client submits the form with nombre empty
- **THEN** the system rejects the submission and shows a specific error message stating that nombre is required

#### Scenario: Contact must be a valid email address
- **WHEN** a client submits the form with contacto "not-an-email"
- **THEN** the system rejects the submission and shows a specific error message stating that contacto must be a valid email address

### Requirement: Unique complaint code and initial state
The system SHALL assign each registered complaint a unique code with the format `RC-` followed by a zero-padded sequential number starting at `RC-0001`, and SHALL register the complaint with estado_actual 'Nuevo'.

#### Scenario: First complaint receives RC-0001
- **WHEN** the first complaint of the installation is registered
- **THEN** its codigo_unico is exactly "RC-0001" and its estado_actual is 'Nuevo'

#### Scenario: Successive complaints get consecutive codes
- **WHEN** two additional complaints are registered after "RC-0001" already exists
- **THEN** their codigo_unico values are "RC-0002" and "RC-0003" respectively

#### Scenario: Duplicate codes are never issued
- **WHEN** a client registers a complaint and the confirmation is displayed
- **THEN** the code shown in the confirmation is unique among all registered complaints

### Requirement: Registration audit entry
The system SHALL record, for every complaint registered, the date, the time and the user that entered the complaint in the audit trail.

#### Scenario: Audit entry written at registration
- **WHEN** a complaint is registered at 2026-03-05 10:15 by the public form
- **THEN** the audit trail contains an entry for that complaint with the registration date 2026-03-05, the time 10:15 and the registered user

### Requirement: Automatic detection and association of repeated complaints
The system SHALL detect, at registration time, an existing complaint of the same client with the same numero_pedido registered within the last 7 days, and SHALL associate the new complaint automatically to that existing record.

#### Scenario: Repeat complaint within 7 days is associated
- **WHEN** a client with cliente_id 7 and numero_pedido "P-100" registers a complaint and another complaint with the same cliente_id and numero_pedido exists from 3 days ago
- **THEN** the new complaint is stored with reclamo_asociado_id pointing to the complaint registered 3 days ago and the client is notified in the confirmation that the claim is linked to an existing one

#### Scenario: Repeat claim older than 7 days is not associated
- **WHEN** a client with cliente_id 7 and numero_pedido "P-100" registers a complaint and the previous complaint with the same cliente_id and numero_pedido was registered 10 days ago
- **THEN** the new complaint is stored with an empty reclamo_asociado_id

#### Scenario: Different order number is not associated
- **WHEN** a client with cliente_id 7 registers a complaint with numero_pedido "P-200" while a complaint with cliente_id 7 and numero_pedido "P-100" exists from 1 day ago
- **THEN** the new complaint is stored with an empty reclamo_asociado_id

### Requirement: Responsive and operable mobile interface
The system SHALL render the public complaint form so that it can be viewed and operated optimally on mobile phones.

#### Scenario: Form usable on a mobile viewport
- **WHEN** a client opens the complaint form on a viewport of 360 pixels width
- **THEN** the form fields, the submit control and the error messages are visible and operable without horizontal scrolling

### Requirement: Specific error messages
The system SHALL show specific error messages when validation fails or when the complaint cannot be submitted, naming the cause of the failure.

#### Scenario: Validation failure names the field
- **WHEN** the description field is empty and the form is submitted
- **THEN** the error message displayed next to the form identifies the description field as the cause

#### Scenario: Submission failure is reported
- **WHEN** the storage of the complaint fails while the form is being submitted
- **THEN** the system displays an error message stating that the complaint could not be registered and no confirmation is shown
