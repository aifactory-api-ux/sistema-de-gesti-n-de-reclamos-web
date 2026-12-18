# Spec Delta

## Purpose

Define the operations manager report: the default date range, the custom range selection, the metrics shown per state, the average response time and the Excel export that excludes client contact data.

## ADDED Requirements

### Requirement: Report defaults to the last month
The system SHALL show the report with data and metrics of the last month by default, without the user selecting a range.

#### Scenario: Default range is the last month
- **WHEN** a user with role 'Gerente de Operaciones' opens the report on 2026-03-20
- **THEN** the report covers the period from 2026-02-20 to 2026-03-20 and shows only the complaints registered in that period

### Requirement: Custom date range filters and recalculates the metrics
The system SHALL allow selecting a custom date range, filtering the complaints to that range and recalculating the metrics for it.

#### Scenario: Custom range applied
- **WHEN** the manager selects the range from 2026-01-01 to 2026-01-31
- **THEN** only the complaints registered between those dates are counted and the metrics are recalculated for that period

#### Scenario: Empty range result
- **WHEN** the manager selects a range with no complaints
- **THEN** the report shows the metrics with zero values and an empty listing

### Requirement: Report shows the total of complaints per state
The system SHALL show the total number of complaints for each state: Nuevo, En revisión, Respondido, Cerrado and Escalado.

#### Scenario: Totals per state
- **WHEN** the report is shown for a period containing 3 complaints in 'Nuevo', 1 in 'En revisión', 2 in 'Respondido', 4 in 'Cerrado' and 1 in 'Escalado'
- **THEN** the report shows 3, 1, 2, 4 and 1 respectively for those five states

### Requirement: Report shows the average response time of closed complaints
The system SHALL show the average time between registration and closure of the complaints closed within the selected period.

#### Scenario: Average response time
- **WHEN** two complaints closed in the period took 24 hours and 48 hours to close
- **THEN** the report shows an average response time of 36 hours

#### Scenario: No closed complaints in the period
- **WHEN** the selected period contains no closed complaints
- **THEN** the average response time is shown as not available and no division error occurs

### Requirement: Excel export contains the report columns
The system SHALL export to Excel one row per complaint in the selected range with the columns: reclamo number, client name, order number, description, channel, state, dates and assigned executive.

#### Scenario: Exported workbook columns
- **WHEN** the manager exports the report for a period
- **THEN** the workbook contains the columns "Numero Reclamo", "Nombre Cliente", "Numero Pedido", "Descripcion", "Canal", "Estado", "Fecha Registro", "Fecha Limite", "Fecha Cierre" and "Ejecutivo Asignado"

#### Scenario: Exported rows match the range
- **WHEN** the manager exports a range that contains 5 complaints
- **THEN** the workbook contains exactly 5 data rows for those complaints

### Requirement: Excel export excludes client contact data
The system SHALL exclude obligatorily the client phone and email from the exported workbook.

#### Scenario: No contact columns in the export
- **WHEN** the manager exports the report to Excel
- **THEN** the workbook contains no column for the client phone and no column for the client email, and no cell contains the client contact value

#### Scenario: Contact value absent from every exported row
- **WHEN** the manager exports the report to Excel
- **THEN** no exported row contains the client phone value nor the client email value in any column

### Requirement: Export respects the selected date range
The system SHALL export only the complaints that belong to the date range selected in the report.

#### Scenario: Export limited to the range
- **WHEN** the manager selects the range from 2026-01-01 to 2026-01-31 and exports
- **THEN** no complaint registered outside that range appears in the workbook

#### Scenario: Export of the default range
- **WHEN** the manager exports without changing the default range
- **THEN** the workbook contains only the complaints of the last month
