# Clínica del PC v7 · Verificación

Ejecutar `npm test` y `npm run build`. Las pruebas cubren autenticación, RUT, filtros, órdenes, migración, QR, actividades, contacto, CSV, credenciales, bajas, conflictos de propietario y autorización de entrega.

## Prueba manual pendiente en navegador

Usar datos ficticios en una pestaña. Capturar los resultados en escritorio y a 375 px de ancho.

| Caso | Acción y resultado esperado |
|---|---|
| Migración | Abrir el mismo origen con datos v6. Verificar credenciales, plantillas, historial e informes. Recargar tras editar. |
| Registro público | Registrar dos dispositivos con correo. Verificar el consentimiento, la tarjeta con destinatario, la marca, el modelo y el código de cada equipo, la copia del código y las instrucciones de entrega. Probar en ambos formularios que un correo vacío o inválido impide guardar. Consultar por RUT y orden. |
| Recepción | Abrir el QR. Registrar presencialmente como recepcionista y profesor. No debe aparecer selector en el formulario. Comparar ambos estados en Asignación de equipos. |
| Carga | Asignar una orden y buscar al mismo alumno para otra del mismo RUT registrada aparte. Verificar bloqueo y motivo en tabla y ficha. Otro RUT debe permitir asignar y aumentar la carga. |
| Alumno | Probar contacto, relato y notas iniciales. Añadir especialidad y tarea personalizada. Dejar una respuesta vacía y comprobar el bloqueo. Completar sin comentarios y verificar el progreso. |
| Retiro | Como alumno asignado, finalizar checklist, simular aviso y completar el informe. Verificar que Confirmar entrega siga deshabilitado hasta confirmar la prueba conjunta. Recargar y registrar la entrega. Revisar encuesta, indicadores e historial. Como profesor, consultar el informe y los eventos sin controles de entrega. |
| Nómina | Comprobar que recepción y alumnos no ven Estudiantes. Como profesor descargar plantilla, probar duplicados y campos vacíos, cancelar la vista previa y luego confirmar un CSV válido. Ingresar con las nuevas claves. |
| Bajas | Agregar manualmente, cancelar y confirmar eliminación. Verificar bloqueo con órdenes activas y desactivación con historial. Recargar y comprobar que ambas bajas impiden iniciar sesión. |
| Regresión | Comprobar filtros, corrección de modelo y serie, anulación con motivo, edición de plantillas y consulta de avisos. |
