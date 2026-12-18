# Spec Delta

## Purpose

Define the preventive SLA alert emitted at 36 hours, delivered by email and surfaced inside the application as a highlighted notice with the remaining hours to the 48-hour limit.

## ADDED Requirements

### Requirement: Alert is generated at 36 hours of elapsed time
The system SHALL generate an alert for every complaint that has reached 36 hours of elapsed time while still in state 'Nuevo' or 'En revisión', storing the elapsed hours, the alert type and the generation date.

#### Scenario: Alert generated at 36 hours
- **WHEN** a complaint registered 36 hours ago is still in state 'Nuevo'
- **THEN** an alert is generated for it with horas_transcurridas 36 and tipo_alerta 'preventiva'

#### Scenario: No alert below 36 hours
- **WHEN** a complaint registered 20 hours ago is still in state 'Nuevo'
- **THEN** no alert is generated for it

#### Scenario: No alert for answered complaints
- **WHEN** a complaint registered 40 hours ago is in state 'Respondido'
- **THEN** no alert is generated for it

### Requirement: Alert is notified by email
The system SHALL send an email notification to the internal support address when the preventive alert is generated.

#### Scenario: Internal email is sent
- **WHEN** an alert is generated for complaint "RC-0012"
- **THEN** an email is sent to the internal support address mentioning "RC-0012"

### Requirement: Alert is shown as a highlighted notice in the application
The system SHALL show a highlighted notice inside the application indicating the identifier of the complaint and the hours remaining to the 48-hour limit.

#### Scenario: Notice shows identifier and remaining hours
- **WHEN** an agent opens the application and complaint "RC-0012" has a pending preventive alert
- **THEN** a highlighted notice shows "RC-0012" and that 12 hours remain to the 48-hour limit

#### Scenario: No notice without pending alerts
- **WHEN** an agent opens the application and no complaint has a pending alert
- **THEN** no highlighted notice is displayed

### Requirement: Pending alerts are listed and can be acknowledged
The system SHALL list the pending alerts with their complaint identifier and elapsed hours, and SHALL allow marking an alert as attended.

#### Scenario: Alert acknowledged
- **WHEN** an agent acknowledges the alert of complaint "RC-0012"
- **THEN** the alert is stored with atendida true and it is no longer listed as pending

### Requirement: Deadline is set at 48 hours from registration
The system SHALL set the complaint deadline at 48 hours from the registration date.

#### Scenario: Deadline computed from registration
- **WHEN** a complaint is registered on 2026-03-05 08:00
- **THEN** its fecha_limite is 2026-03-07 08:00
