# Spec Delta

## Purpose

Define how the project is delivered as a containerized application: a Dockerfile in the repository root and a root docker-compose.yml that build and run the web application with its database.

## ADDED Requirements

### Requirement: Root Dockerfile builds and runs the application
The system SHALL provide a Dockerfile in the repository root that installs the application dependencies, exposes the application port and starts the web application, so that the container serves the public complaint form and the internal application.

#### Scenario: Dockerfile declares the build and start steps
- **WHEN** the Dockerfile in the repository root is inspected
- **THEN** it declares an install step for the application dependencies, an exposed application port and a start command that runs the web application

#### Scenario: Container serves the application
- **WHEN** the image built from the root Dockerfile is started
- **THEN** the application listens on the exposed port and answers the public complaint form request

#### Scenario: Container start applies the database schema
- **WHEN** the container starts
- **THEN** the database schema of the contract is created before the application accepts requests

### Requirement: Root docker-compose.yml runs the project with its database
The system SHALL provide a docker-compose.yml in the repository root that defines the application service built from the root Dockerfile and a PostgreSQL service, wiring them so the application reaches the database, and SHALL publish the application port.

#### Scenario: Compose defines application and database services
- **WHEN** the docker-compose.yml in the repository root is inspected
- **THEN** it defines an application service built from the root Dockerfile and a PostgreSQL service, with the application depending on the database

#### Scenario: Compose wires the database connection
- **WHEN** the docker-compose.yml is inspected
- **THEN** the application service receives the database host, port, name, user and password through environment variables pointing to the PostgreSQL service

#### Scenario: Compose publishes the application port
- **WHEN** the docker-compose.yml is inspected
- **THEN** a host port is published for the application service

### Requirement: Container build works from a clean checkout
The system SHALL keep the Dockerfile self-contained, so that every file copied into the image exists in the repository.

#### Scenario: Copy sources exist
- **WHEN** the copy instructions of the root Dockerfile are checked against the repository files
- **THEN** every source path referenced by a copy instruction exists in the repository
