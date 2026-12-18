# Spec Delta

## Purpose

Define authentication and role-based access control for the internal application, including role-specific visibility of client contact data and the sanitization applied to API responses.

## ADDED Requirements

### Requirement: Internal access requires authentication
The system SHALL require an authenticated session based on correo_electronico and password before showing any internal view, and SHALL reject unauthenticated requests to internal endpoints.

#### Scenario: Unauthenticated request is rejected
- **WHEN** a request to the internal complaints list is made without a valid session
- **THEN** the system rejects the request with an unauthorized error and shows no complaint data

#### Scenario: Valid credentials open a session
- **WHEN** a user with role 'Atención al Cliente' authenticates with a valid correo_electronico and password
- **THEN** the system opens a session and shows the internal inbox

#### Scenario: Invalid credentials are rejected
- **WHEN** a user authenticates with a valid correo_electronico and a wrong password
- **THEN** the system rejects the login with a specific error message and opens no session

### Requirement: Session expires after 30 minutes of inactivity
The system SHALL end the session automatically after 30 minutes of inactivity and SHALL require a new login.

#### Scenario: Session expires after inactivity
- **WHEN** an internal user makes no request for 30 minutes and then requests the inbox
- **THEN** the system rejects the request with an unauthorized error and requires a new login

### Requirement: Three internal roles exist with their permissions
The system SHALL provide the roles 'Atención al Cliente', 'Jefa de Servicio' and 'Gerente de Operaciones', and SHALL store them in ROL with a name and a description.

#### Scenario: Role catalog is available
- **WHEN** the roles are listed
- **THEN** the three roles 'Atención al Cliente', 'Jefa de Servicio' and 'Gerente de Operaciones' are present

### Requirement: Only support roles can see client contact data
The system SHALL show the client contact data (dato_contacto and tipo_contacto) only to users with role 'Atención al Cliente' or 'Jefa de Servicio', and SHALL omit it for any other role.

#### Scenario: Support agent sees the contact
- **WHEN** a user with role 'Atención al Cliente' opens the detail of a complaint
- **THEN** the client contact data is shown

#### Scenario: Jefa de Servicio sees the contact
- **WHEN** a user with role 'Jefa de Servicio' opens the detail of a complaint
- **THEN** the client contact data is shown

#### Scenario: Manager does not see the contact
- **WHEN** a user with role 'Gerente de Operaciones' opens any view of the system
- **THEN** no client contact data is visible in that view

### Requirement: API responses sanitize contact fields by role
The system SHALL sanitize the contact fields of the API responses according to the role of the authenticated user, omitting them for roles that lack that permission.

#### Scenario: Sanitized API response for the manager
- **WHEN** a user with role 'Gerente de Operaciones' requests the complaints list API
- **THEN** the returned complaint objects contain no dato_contacto and no tipo_contacto field

#### Scenario: Complete API response for the support agent
- **WHEN** a user with role 'Atención al Cliente' requests the complaints list API
- **THEN** the returned complaint objects contain the dato_contacto and tipo_contacto fields

### Requirement: Inactive users cannot authenticate
The system SHALL reject the login of a user whose activo flag is false.

#### Scenario: Inactive user is rejected
- **WHEN** a user with activo false attempts to log in with valid credentials
- **THEN** the system rejects the login with a specific error message and opens no session

### Requirement: Public form is protected against mass submission
The system SHALL protect the public complaint form against automated mass submissions by rate limiting the requests per origin and requiring an explicit acceptance of the data protection notice before the complaint is registered.

#### Scenario: Excess requests are rejected
- **WHEN** the public registration endpoint receives more submissions than the configured limit from the same origin in a minute
- **THEN** the system rejects the additional submissions with a specific error message and does not register complaints for them

#### Scenario: Data protection notice must be accepted
- **WHEN** a client submits the form without accepting the data protection notice
- **THEN** the system rejects the submission with a specific error message and registers no complaint
