# Spec Delta

## Purpose

Define the automatic client notification by email: when it is sent, to which address, what content it carries and how the delivery outcome is logged.

## ADDED Requirements

### Requirement: Client receives an email when the complaint is answered
The system SHALL send an automatic email to the client when the complaint state changes to 'Respondido'.

#### Scenario: Email sent on transition to Respondido
- **WHEN** a complaint registered with contacto "ana@example.com" changes from 'En revisión' to 'Respondido'
- **THEN** an email is sent to "ana@example.com" and the complaint is stored with estado_actual 'Respondido'

### Requirement: Email goes to the address registered in the form
The system SHALL send the notification to the dato_contacto of the CLIENTE linked to the complaint.

#### Scenario: Notification address equals the registered contact
- **WHEN** a complaint linked to a client with dato_contacto "pedro@example.com" reaches the state 'Respondido'
- **THEN** the email is delivered to "pedro@example.com" and to no other address

### Requirement: Email includes the unique code and the submitted description
The system SHALL include in the email body the unique complaint code and the description submitted by the client.

#### Scenario: Email content includes code and description
- **WHEN** an email is sent for complaint "RC-0007" whose description is "El pedido llegó con el producto dañado"
- **THEN** the email body contains "RC-0007" and "El pedido llegó con el producto dañado"

### Requirement: Email includes the agent response and the final state
The system SHALL include in the email body the response text written by the agent and the final state of the complaint.

#### Scenario: Email content includes response text and state
- **WHEN** an email is sent for a complaint that moves to 'Respondido' with the response "Reenviamos el producto por courier"
- **THEN** the email body contains "Reenviamos el producto por courier" and the state 'Respondido'

### Requirement: Delivery outcome is logged
The system SHALL record the delivery outcome of every notification email, including the sent timestamp and whether the client was notified.

#### Scenario: Successful delivery is logged
- **WHEN** an email for a complaint is accepted by the mail server
- **THEN** the response record for that complaint shows correo_notificado true and the sending date is stored

#### Scenario: Failed delivery is logged
- **WHEN** the mail server rejects the email for a complaint
- **THEN** the delivery log records the failure for that complaint and the system shows a specific error message

### Requirement: Email is sent only on state change or formal response
The system SHALL send the notification email only when the complaint state changes or when a formal response is added, and SHALL NOT send it for reads, list views, filters, exports or internal comments.

#### Scenario: No email on listing
- **WHEN** an agent opens the inbox list
- **THEN** no notification email is sent for any complaint

#### Scenario: Email on formal response added
- **WHEN** a formal response is added to a complaint that was already in state 'Respondido'
- **THEN** a notification email is sent to the client contact

#### Scenario: No email on internal change
- **WHEN** an agent changes a complaint from 'Respondido' to 'Escalado'
- **THEN** no client notification email is sent

#### Scenario: No email on export
- **WHEN** a manager exports the report to Excel
- **THEN** no notification email is sent
