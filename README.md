# Clínica del PC — INACAP · Prototipo frontend (v7)

Proyecto académico desarrollado con **React 19, TypeScript y Vite**. Identidad visual negro/rojo/blanco. Incluye tres roles, asignación independiente, checklist extensible y comunicaciones de demostración. No incorpora backend ni requiere servicios externos para sus flujos locales.

## Requisitos y cómo ejecutar

- Node.js 22.13+ con soporte para ejecutar pruebas TypeScript. Verificado con Node 26.15.
- VS Code y navegador actualizado.
- Descomprimir el ZIP, abrir **la carpeta `clinica-pc-inacap`** (la que contiene `package.json`) y ejecutar:

```powershell
npm install
npm run dev
```

Abrir la dirección local que muestre la terminal, normalmente `http://127.0.0.1:5173/`.

Para pruebas automáticas, ejecutar `npm test`. Para comprobar el bundle localmente, `npm run build`.

**IMPORTANTE:** el login, almacenamiento, roles, notificaciones y encuesta son *simulados* porque este proyecto es solo frontend. No debe utilizarse con datos reales de clientes. Todo lo que se introduce se almacena en el `localStorage` del navegador; una URL distinta, otro navegador o un teléfono **no comparten datos** con este equipo.

## Credenciales de demostración

| Rol | Usuario | Contraseña de demostración |
|---|---|---|
| Profesor / Administrador | `profesor@demo.local` | `ClinicaDemo2026!` |
| Recepcionista | `recepcion@demo.local` | `RecepcionDemo2026!` |
| Alumna 1 (Alexandra) | `al-01` | `AlumnoDemo01!` |
| Alumno 2 (Alejandro) | `al-02` | `AlumnoDemo02!` |
| Alumno 3 (Alexis) | `al-03` | `AlumnoDemo03!` |
| Alumna 4 (Camila) | `al-04` | `AlumnoDemo04!` |
| Alumno 5 (Matías) | `al-05` | `AlumnoDemo05!` |
| Alumna 6 (Fernanda) | `al-06` | `AlumnoDemo06!` |

Un **único formulario de login** detecta el rol a partir de las credenciales. No hay botones de ingreso automático por perfil. Las claves están visibles en el código porque es una demostración; **no es autenticación real segura**.

## Recorrido de la versión 7

1. El cliente registra uno o varios equipos mediante el enlace o QR. El correo es obligatorio tanto en línea como en recepción. El comprobante público muestra una tarjeta con el destinatario, marca, modelo y código por equipo e instrucciones para la entrega. La aplicación comprueba el formato del correo, sin verificar la existencia del buzón. La notificación solo se muestra en pantalla. Puede consultar la orden con RUT y código.
2. Recepción o el profesor también pueden registrar presencialmente. En **Asignación de equipos**, las inscripciones de internet requieren confirmar la recepción física. Las presenciales ya están recepcionadas. También se conserva el acceso rápido desde la tabla y la ficha.
3. El selector muestra la carga activa. Un alumno puede atender a varios propietarios. Una segunda orden del mismo RUT queda bloqueada para ese alumno hasta entregar o anular la anterior.
4. El alumno abre su ficha, usa el contacto simulado por WhatsApp o correo y escribe el relato del cliente (mínimo 10 caracteres). Puede añadir observaciones generales iniciales. El checklist básico admite especialidades y actividades propias. Cada respuesta requiere Sí, No o N/A. Los comentarios individuales son opcionales.
5. Tras finalizar el checklist, el alumno simula el aviso de retiro con encuesta, completa las observaciones finales (mínimo 15 caracteres) y pulsa **Finalizar atención técnica**. El mismo alumno confirma la prueba conjunta con el propietario y pulsa **Confirmar entrega** al entregar el equipo. El profesor supervisa las atenciones y consulta informes e historial sin autorizar el retiro. Conserva las funciones de corrección, anulación, plantillas y revisión de avisos.

## Estudiantes

Solo el profesor administra el listado. Puede agregar un estudiante o descargar la plantilla, editarla en Excel y guardarla como CSV UTF-8 con coma o punto y coma. Usa dos columnas simples, sin separadores internos.

```csv
id;nombre
al-100;Andrea Demo
```

El ID debe comenzar con letra ASCII o número y admite punto, guion y guion bajo (2 a 40 caracteres). El nombre admite letras, espacios, puntos, apóstrofos y guiones (2 a 80 caracteres). Se rechaza el lote completo ante errores o IDs repetidos, sin distinguir mayúsculas. Revisa la vista previa antes de confirmar. La tabla muestra las claves ficticias. Las bajas requieren confirmación. Con historial se desactiva el acceso y con órdenes activas se bloquea la baja.

## Migración y Render

Se mantiene `clinica-pc-demo-v2` en el mismo origen del navegador. Al leer v6 se inicializa la nómina con sus claves originales si falta. La migración se guarda al siguiente cambio. Las entregas previas conservan su cierre. Las órdenes notificadas pendientes conservan su informe y requieren cierre del alumno. Usa una sola pestaña para evitar sobrescribir cambios.

Render puede servir este sitio estático con `npm ci && npm run build` y directorio `dist`. No requiere variables ni servicios adicionales.

## QR: qué demuestra y qué falta en producción

El QR contiene una URL estándar de navegador. Se calcula al abrir la vista de recepcionista, sin depender de servicios externos. En un despliegue público, el QR de esa URL enviaría al cliente al mismo formulario. En el proyecto local, una URL que contenga `localhost` o `127.0.0.1` **no abrirá la página en otro móvil** (ese destino apunta al propio celular). Y aunque se abra mediante otra dirección, el frontend **no sincroniza las solicitudes entre dispositivos**. Por eso la demostración integral debe hacerse en el mismo navegador, o con un backend real más adelante.

## Pruebas y seguridad

Consulta [el plan de pruebas](EVIDENCIAS_Y_PRUEBAS.md).

**Limitaciones de seguridad:** al ser una aplicación sin servidor, las claves son públicas en el bundle, el control de acceso es solo visual, cualquiera con herramientas del navegador puede leer/alterar `localStorage`, no hay auditoría inmutable, envío real de correos ni autorización segura. No se puede demostrar el cumplimiento de OWASP, ISO 27001 ni de la legislación únicamente por simular estas pantallas. Para producción se requerirían backend y base de datos, control de acceso y sesiones en el servidor, cifrado de comunicaciones, protección y retención de datos, consentimiento/base legal adecuada y servicio de correo.

## Dependencias

React, React DOM, Vite, TypeScript. Generador QR local basado en QRCode for JavaScript (Kazuhiko Arase, MIT), incluido en `public/qr-engine.js`; ver archivos de licencias QR.
