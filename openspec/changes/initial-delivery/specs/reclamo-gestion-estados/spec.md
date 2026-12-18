# Spec Delta

## Purpose

Define the internal complaint inbox for the customer service team: listing, ordering, filtering, detail view, valid state transitions, audit trail, formal responses and the escalated-closure permission rules.

## ADDED Requirements

### Requirement: Inbox lists complaints ordered by creation date
The system SHALL show the internal inbox listing complaints ordered by creation date, most recent first, by default.

#### Scenario: Inbox is ordered by creation date
- **WHEN** an agent opens the inbox and three complaints exist with registration dates 2026-03-01, 2026-03-05 and 2026-03-03
- **THEN** the listed order is the complaint registered on 2026-03-05, then 2026-03-03, then 2026-03-01

#### Scenario: Empty inbox
- **WHEN** an agent opens the inbox and no complaints exist
- **THEN** the system shows an empty-state message instead of any complaint row

### Requirement: Inbox can be filtered by state
The system SHALL allow filtering or classifying the complaints in the inbox by state: Nuevo, En revisión, Respondido, Cerrado and Escalado.

#### Scenario: Filter by state
- **WHEN** an agent filters the inbox by state 'En revisión'
- **THEN** only the complaints whose estado_actual is 'En revisión' are shown

#### Scenario: Filter by state with no matches
- **WHEN** an agent filters the inbox by state 'Escalado' and no complaint is in that state
- **THEN** the system shows the empty-state message and no complaint row

### Requirement: Complaint detail shows the complete complaint
The system SHALL show the complete details of a selected complaint, including codigo_unico, nombre_completo, dato_contacto, tipo_contacto, canal, numero_pedido, descripcion, estado_actual, fecha_registro, fecha_limite, the state history and the formal responses.

#### Scenario: Detail of a selected complaint
- **WHEN** an agent opens the detail of complaint "RC-0001"
- **THEN** the page shows its unique code, the client name, the contact data, the channel, the order number, the description, the current state, the registration date, the deadline and its history

### Requirement: Only valid state transitions are allowed
The system SHALL allow only the following state transitions: 'Nuevo' -> 'En revisión', 'En revisión' -> 'Respondido', and 'Respondido' -> 'Cerrado' or 'Respondido' -> 'Escalado'. Any other transition SHALL be rejected with a specific error message.

#### Scenario: Valid transition is accepted
- **WHEN** an agent changes a complaint in state 'Nuevo' to 'En revisión'
- **THEN** the complaint is stored with estado_actual 'En revisión'

#### Scenario: Transition from Respondido to Cerrado
- **WHEN** an agent changes a complaint in state 'Respondido' to 'Cerrado'
- **THEN** the complaint is stored with estado_actual 'Cerrado'

#### Scenario: Transition from Respondido to Escalado
- **WHEN** an agent changes a complaint in state 'Respondido' to 'Escalado'
- **THEN** the complaint is stored with estado_actual 'Escalado'

#### Scenario: Invalid transition is rejected
- **WHEN** an agent attempts to change a complaint in state 'Nuevo' directly to 'Cerrado'
- **THEN** the change is rejected, the complaint keeps estado_actual 'Nuevo' and a specific error message states that the transition is not allowed

### Requirement: Every state change is traced with date, time and user
The system SHALL record automatically, for every state change, the previous state, the new state, the justification, the date, the time and the authenticated user that performed the change.

#### Scenario: Audit trail entry on transition
- **WHEN** an agent named "Luis Pérez" changes a complaint from 'Nuevo' to 'En revisión' on 2026-03-05 at 10:15
- **THEN** the state history contains an entry with estado_anterior 'Nuevo', estado_nuevo 'En revisión', the date 2026-03-05, the time 10:15 and the user "Luis Pérez"

#### Scenario: Justification is stored
- **WHEN** an agent changes a state and writes the justification "Falta información del transportista"
- **THEN** the state history entry stores that justification

### Requirement: Closing a complaint marks it as formally resolved
The system SHALL set fecha_cierre and mark the complaint as formally resolved when it reaches the state 'Cerrado'.

#### Scenario: Closing records the closing date
- **WHEN** a complaint in state 'Respondido' is moved to 'Cerrado' on 2026-03-06
- **THEN** the complaint is stored with estado_actual 'Cerrado' and fecha_cierre set to 2026-03-06

#### Scenario: Closing is not applied on other states
- **WHEN** a complaint is moved to 'En revisión'
- **THEN** its fecha_cierre remains empty

### Requirement: Elapsed time in open states is counted
The system SHALL count the elapsed time since the complaint creation date while the complaint is in state 'Nuevo' or 'En revisión'.

#### Scenario: Elapsed time in En revisión
- **WHEN** a complaint registered on 2026-03-05 08:00 is in state 'En revisión' and the time is read on 2026-03-05 14:00
- **THEN** the reported elapsed time is 6 hours

#### Scenario: Elapsed time stops counting in other states
- **WHEN** a complaint is in state 'Respondido'
- **THEN** the elapsed time reported for the open-state counter is 0 hours

### Requirement: Remaining SLA time is shown in the inbox
The system SHALL show a visual indicator in the inbox with the remaining time to reach the 48-hour limit.

#### Scenario: Remaining hours shown
- **WHEN** a complaint registered 12 hours ago is still in state 'Nuevo'
- **THEN** the inbox row shows a remaining-time indicator of 36 hours to the 48-hour limit

#### Scenario: Remaining time for a complaint past the limit
- **WHEN** a complaint registered 50 hours ago is still in state 'Nuevo'
- **THEN** the inbox row shows an overdue remaining-time indicator for the 48-hour limit

### Requirement: Inbox can be sorted by SLA urgency
The system SHALL allow sorting the complaint list by urgency of SLA deadline.

#### Scenario: Sorting by SLA urgency
- **WHEN** an agent sorts the list by SLA urgency
- **THEN** the complaints whose fecha_limite is closest appear first and those whose fecha_limite is farthest appear last

### Requirement: Age of open cases is monitored
The system SHALL monitor the age of the complaints that remain in state 'Nuevo' or 'En revisión'.

#### Scenario: Age of an open case
- **WHEN** a complaint registered on 2026-03-01 is still in state 'Nuevo' and the age is read on 2026-03-05
- **THEN** the system reports its age as 4 days

### Requirement: Only the Jefa de Servicio can close escalated complaints
The system SHALL validate in the backend that only a user whose role is 'Jefa de Servicio' can change the state of a complaint from 'Escalado' to 'Cerrado'. Any other authenticated role SHALL receive a permission error and the state SHALL remain 'Escalado'.

#### Scenario: Jefa de Servicio closes an escalated complaint
- **WHEN** a user with role 'Jefa de Servicio' changes a complaint from 'Escalado' to 'Cerrado'
- **THEN** the complaint is stored with estado_actual 'Cerrado'

#### Scenario: Regular agent is denied by the backend
- **WHEN** a user with role 'Atención al Cliente' attempts to change a complaint from 'Escalado' to 'Cerrado'
- **THEN** the backend rejects the request with a permission error and the complaint keeps estado_actual 'Escalado'

#### Scenario: Manager is denied by the backend
- **WHEN** a user with role 'Gerente de Operaciones' attempts to change a complaint from 'Escalado' to 'Cerrado'
- **THEN** the backend rejects the request with a permission error and the complaint keeps estado_actual 'Escalado'

### Requirement: Closure option is hidden or blocked for regular agents
The system SHALL hide or disable the closure option for complaints in state 'Escalado' when the authenticated user is not the Jefa de Servicio.

#### Scenario: Closure option not offered to a regular agent
- **WHEN** an agent with role 'Atención al Cliente' opens the detail of a complaint in state 'Escalado'
- **THEN** no closure control is offered for that complaint

#### Scenario: Closure option offered to the Jefa de Servicio
- **WHEN** the Jefa de Servicio opens the detail of a complaint in state 'Escalado'
- **THEN** a closure control is offered

### Requirement: Escalated closure is audited
The system SHALL record in the audit trail the user who performed the definitive closure of an escalated complaint, together with the previous state 'Escalado', the new state 'Cerrado', the date and the time.

#### Scenario: Audit entry for escalated closure
- **WHEN** the Jefa de Servicio "María Soto" closes an escalated complaint on 2026-03-07 at 09:00
- **THEN** the audit trail contains an entry with estado_anterior 'Escalado', estado_nuevo 'Cerrado', the date 2026-03-07, the time 09:00 and the user "María Soto"

### Requirement: Formal response can be written to the client
The system SHALL allow an agent to write a formal response to the complaint, storing the text and the sending date.

#### Scenario: Formal response recorded
- **WHEN** an agent writes the response "Reenviamos el producto por courier" on a complaint in state 'En revisión'
- **THEN** the response is stored with that text, the sending date and the author, and the complaint moves to state 'Respondido'

#### Scenario: Empty response is rejected
- **WHEN** an agent submits an empty response
- **THEN** the response is rejected with a specific error message and no response row is stored
