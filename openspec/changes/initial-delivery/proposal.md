# Proposal

## Why

Hoy 1 de cada 5 reclamos de la tienda se pierde: nunca queda registrado, nadie responde y el cliente termina reclamando públicamente y abandoning la compra. Este cambio crea desde cero una aplicación web donde **el 100% de los reclamos queda registrado**, el equipo de atención responde trazablemente y el cliente recibe respuesta por correo, con el objetivo de responder el 90% de los casos en menos de 48 horas.

## What Changes

- Se crea una aplicación web nueva (proyecto desde cero) para registrar y gestionar reclamos de una tienda.
- Formulario público (sin login) donde el cliente ingresa nombre, contacto, canal (Correo, WhatsApp, Web) y descripción; el número de pedido es opcional.
- Cada reclamo recibe un código único incremental `RC-0001` y arranca en estado `Nuevo`, con registro de auditoría de fecha, hora y usuario.
- Bandeja interna para el equipo de atención: lista ordenada por fecha de creación, filtros por estado, detalle completo del reclamo, cambio de estado y respuesta formal al cliente.
- Flujo de estados con transiciones válidas: `Nuevo` → `En revisión` → `Respondido` → `Cerrado` o `Escalado`; toda transición queda en bitácora de auditoría (fecha, hora, usuario).
- Detección y asociación automática de reclamos del mismo cliente y número de pedido dentro de una ventana de 7 días.
- Cierre de reclamos escalados reservado exclusivamente a la Jefa de Servicio (validado en backend y reflejado en la interfaz).
- Envío automático de correo al cliente al pasar a `Respondido`, incluyendo el número de reclamo, la descripción enviada, el texto de la respuesta y el estado final, con log del estado de entrega.
- Alerta preventiva a las 36 horas: correo interno y aviso destacado en la aplicación con el identificador del reclamo y las horas restantes para el límite de 48 horas.
- Indicador en la bandeja con el tiempo restante para las 48 horas y ordenamiento por urgencia de vencimiento de SLA.
- RBAC con tres roles (Atención al Cliente, Jefa de Servicio, Gerente de Operaciones): el Gerente de Operaciones nunca ve datos de contacto y el Excel exportado excluye teléfono y correo electrónico.
- Dashboard del Gerente de Operaciones: por defecto último mes, con rango de fechas configurable, totales por estado, tiempo promedio de respuesta de reclamos cerrados y exportación a Excel que respeta el rango y omite datos de contacto.
- Interfaz responsiva operable en celulares y panel de escritorio, con mensajes de error específicos ante fallos de validación o de envío.
- El proyecto se entrega containerizado: `Dockerfile` en la raíz y `docker-compose.yml` en la raíz que construyen y ejecutan la aplicación (con PostgreSQL y un servidor de correo de desarrollo para pruebas).

## Capabilities

### New Capabilities
- `reclamo-modelo-datos`: Modelo relacional persistente con las entidades y campos del contrato (ROL, USUARIO, CLIENTE, CANAL_ORIGEN, RECLAMO, HISTORIAL_ESTADO, RESPUESTA_RECLAMO, ALERTA_PLAZO) y sus relaciones.
- `reclamo-registro-publico`: Registro público de reclamos: formulario, validación de campos obligatorios, código único `RC-0001`, estado inicial `Nuevo`, auditoría de ingreso y asociación automática dentro de 7 días.
- `reclamo-gestion-estados`: Bandeja y detalle para el equipo de atención: orden, filtros por estado, flujo de estados válido, bitácora de auditoría, respuesta formal, cierre de escalados, indicadores y orden por SLA.
- `reclamo-notificaciones`: Envío de correo al cliente al pasar a `Respondido`, contenido exigido, condiciones de envío y log de entrega.
- `reclamo-alertas-sla`: Alerta preventiva de 36 horas por correo y aviso destacado en la aplicación con horas restantes.
- `reclamo-seguridad-rbac`: Roles y permisos, sanitización de datos de contacto según el usuario autenticado, validación de permisos en backend y timeout de sesión.
- `reclamo-reportes`: Dashboard gerencial por rango de fechas, métricas por estado y tiempo promedio de respuesta, y exportación a Excel sin datos de contacto.
- `aplicacion-contenedor`: Construcción y ejecución containerizada del proyecto mediante `Dockerfile` y `docker-compose.yml` de la raíz.

### Modified Capabilities
- (Ninguna: el repositorio no tiene specs previos; `openspec list --specs` no reporta ninguna capacidad existente.)

## Impact

- **Código nuevo**: aplicación web (backend + plantillas HTML responsivas) en el repositorio raíz, con esquema de base de datos, migraciones, cliente de correo, worker de SLA y exportador Excel.
- **Base de datos**: PostgreSQL (RDS en el ambiente de hosting objetivo; PostgreSQL en el `docker-compose.yml` local) con las 8 tablas del contrato de esquema.
- **Servicios externos (fase de hosting)**: Amazon SES para el correo, Amazon EventBridge + invocación horaria para las revisiones de SLA, Amazon S3 para evidencias. En el prototipo se abstraen detrás de interfaces (`Mailer`, `SlaScanner`) con implementaciones locales (SMTP de desarrollo y escaneo interno programado) para no depender de credenciales AWS.
- **Endpoints**: no se alteran endpoints existentes porque el proyecto nace desde cero; se definen endpoints públicos y privados nuevos.
- **Procesos**: interacción con el equipo de la tienda y con los stakeholders para validar alcance (TC036).
- **Riesgos y mitigaciones**: ver `design.md` para el aislamiento de datos de contacto por rol, el alcance de permisos y la degradación suave del servicio de correo.

## ACCEPTANCE CRITERIA

Los siguientes criterios provienen del plan de pruebas de QA y son la referencia de aceptación de la entrega. Cada uno tiene al menos un escenario WHEN/THEN en `specs/`.

1. **TC001**: Validar registro exitoso de reclamo público con todos los campos obligatorios → El sistema muestra un mensaje de confirmación con el identificador único del reclamo y este queda registrado con estado inicial 'Nuevo'.
2. **TC002**: Validar flujo de estados permitidos y registro de auditoría → El sistema permite únicamente las transiciones válidas ('Nuevo' -> 'En revisión', 'En revisión' -> 'Respondido', 'Respondido' -> 'Cerrado' o 'Escalado') y registra automáticamente la fecha, hora y usuario que realiza el cambio de estado.
3. **TC003**: Validar emisión de alerta de 36 horas por correo y en la aplicación → Se envía un correo de alerta y aparece un aviso destacado dentro de la aplicación indicando el identificador del reclamo y las horas restantes para el límite de 48 horas.
4. **TC004**: Validar restricciones de visualización de datos personales para gerencia y exportación Excel → El rol de Gerente de Operaciones no tiene acceso visual a los datos de contacto en ninguna vista del sistema y el archivo Excel exportado excluye obligatoriamente el teléfono y el correo electrónico.
5. **TC005**: Validar detección y asociación automática de reclamos del mismo cliente y pedido dentro de 7 días → El sistema detecta y asocia automáticamente el nuevo reclamo al registro existente dentro del rango de 7 días.
6. **TC006**: La interfaz se visualiza y opera de forma óptima en celulares.
7. **TC007**: Se muestran mensajes de error específicos si falla la validación o el envío.
8. **TC008**: Formulario interno con campos obligatorios: nombre, contacto, canal (Correo, WhatsApp, Web) y descripción; número de pedido opcional.
9. **TC009**: Asignación de identificador único (ej. RC-0001) y estado inicial 'Nuevo'.
10. **TC010**: Registro de auditoría con fecha, hora y usuario que ingresa el reclamo.
11. **TC011**: La bandeja muestra reclamos ordenados por fecha de creación.
12. **TC012**: Permite filtrar o clasificar por estado: nuevo, en revisión y cerrado.
13. **TC013**: Muestra los detalles completos de un reclamo seleccionado.
14. **TC014**: Al pasar al estado 'Respondido', el cliente recibe automáticamente un correo electrónico con la respuesta y su número de reclamo.
15. **TC015**: Al pasar a 'Cerrado', el reclamo queda marcado formalmente como resuelto.
16. **TC016**: El sistema contabiliza el tiempo transcurrido desde la creación del reclamo en estado Nuevo o En revisión.
17. **TC017**: Se muestra un indicador visual en la bandeja con el tiempo restante para alcanzar las 48 horas.
18. **TC018**: La lista permite ordenar reclamos por urgencia de vencimiento de SLA.
19. **TC019**: El sistema monitorea la antigüedad de los casos en estado Nuevo o En revisión.
20. **TC020**: Validación de permisos en backend para que únicamente la Jefa de Servicio pueda cambiar estado de 'Escalado' a 'Cerrado'.
21. **TC021**: La interfaz bloquea o no muestra la opción de cierre en reclamos escalados a los agentes regulares.
22. **TC022**: Registro en bitácora de auditoría del usuario que realizó el cierre definitivo del caso escalado.
23. **TC023**: Solo el equipo de atención al cliente y la Jefa de Servicio tienen visibilidad de correo y teléfono del cliente.
24. **TC024**: Las respuestas de API sanitizan los campos de contacto según el rol del usuario autenticado.
25. **TC025**: El correo se envía a la dirección registrada en el formulario.
26. **TC026**: Incluye el código o ID único del reclamo y la descripción enviada.
27. **TC027**: Se registra log del estado de entrega del correo.
28. **TC028**: El correo incluye el texto de respuesta del agente y el estado final del reclamo.
29. **TC029**: Se envía únicamente si el estado cambia o se añade una respuesta formal.
30. **TC030**: La vista muestra por defecto los datos y métricas correspondientes al último mes.
31. **TC031**: Permite seleccionar un rango de fechas personalizado para filtrar y recalcular métricas.
32. **TC032**: Muestra el total de reclamos por cada estado (Nuevo, En revisión, Respondido, Cerrado, Escalado).
33. **TC033**: Muestra el tiempo promedio de respuesta para los reclamos cerrados en el período consultado.
34. **TC034**: El archivo Excel contiene número de reclamo, nombre del cliente, número de pedido, descripción, canal, estado, fechas y ejecutivo asignado.
35. **TC035**: La exportación respeta el rango de fechas seleccionado en el reporte.
36. **TC036**: Requerimientos funcionales, alcance y criterios de éxito documentados y validados con los stakeholders de la tienda.
37. **TC037**: Arquitectura de software, componentes y modelo de persistencia definidos y documentados.
38. **TC038**: Mockups y especificaciones de diseño validados para móviles y panel de escritorio.
39. **TC039**: Ambiente de hosting configurado y pipeline de despliegue continuo operativo.
40. **TC040**: Plan de pruebas documentado y casos críticos ejecutados con aprobación de criterios de aceptación.
