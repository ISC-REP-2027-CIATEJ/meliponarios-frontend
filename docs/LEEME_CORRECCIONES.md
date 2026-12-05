# Correcciones de los cinco bloques de KaabMap

## Problemas, causas y soluciones

- **Menú centrado en algunas rutas.** `.field-review dialog` y `.owner-page dialog` aplicaban medidas, márgenes, fondo y relleno de confirmación a cualquier diálogo descendiente. El menú nativo se monta bajo `document.body` y los cuadros locales se identifican por clase. El menú ocupa la altura disponible desde el borde izquierdo, bloquea el desplazamiento de la página, admite desplazamiento interno y mantiene el cierre exterior, Escape, foco de retorno y movimiento reducido.
- **Cabeceras y navegación interna.** Los módulos comparten una cabecera verde y una presentación de acceso con icono y acciones. Se retiraron accesos duplicados entre módulos en Solicitudes, Visitas, Agenda, Equipos, Cobertura, Asignaciones e Investigación. Los controles de actualización, búsqueda, vistas locales, confirmación y cierre permanecen en su pantalla. Auditoría usa la cabecera común.
- **Detalle e historial de visitas.** Los hechos se muestran con etiquetas y valores. Fecha y hora programadas, ubicación, responsable, estado de asignación y estado de ficha se leen por separado. El historial reúne asignación, programación, envío y aprobación cuando hay datos de esos acontecimientos. Ordena por el instante de registro y muestra los hechos sin fecha en un grupo aparte. La programación anterior y la nueva se comparan en el mismo evento. Los motivos y observaciones conservan su texto y saltos de línea.
- **Programar o reprogramar.** El diálogo muestra la programación actual, ofrece revisión antes de guardar y permite volver al formulario. Si la operación queda sin confirmar, ofrece comprobar lo que se guardó. El cierre protege los cambios y devuelve el foco. Los historiales de cobertura y equipos también usan orden ascendente.
- **Acceso y diseño adaptable.** Se distinguen comprobación de sesión, sesión cerrada, acceso restringido y cuenta inactiva cuando la lectura del perfil confirma ese estado. La verificación obligatoria sigue bloqueando los módulos. Seguridad de la cuenta usa la navegación común después de verificar el acceso. La prueba de texto al 200 % encontró un desbordamiento en la cabecera móvil y se corrigió permitiendo que la cuenta ocupe una segunda línea.
- **PDF y Excel.** La cabecera común del PDF usa el nombre KaabMap y elimina el cuadrado amarillo. Se conservan filtros, períodos, celdas y valores. El favicon del repositorio es de Vite y el icono de abeja de la interfaz está incorporado en el código. Queda pendiente el archivo oficial de marca en SVG o PNG con fondo transparente si se quiere incorporar al PDF. El punto de integración es `cabecera` en `src/features/reports/reportPdf.mjs`.

## Fotografías de la revisión básica

El propietario reserva la imagen y sube el archivo al bucket privado `kaabmap-meliponarios`. `listar_imagenes_meliponario` se usa para el propietario activo o el catálogo público. Para la ficha privada de revisión, `obtener_solicitud_basica_territorial` devuelve `imagenes` solo al trabajador asignado a la revisión en curso y autorizado en esa zona. La política de lectura de Storage comprueba el mismo alcance antes de firmar. [Migración de galería](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261028060021_galeria_meliponarios.sql#L163) · [Migración de fotos de revisión básica](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261115230000_fotos_revision_basica_especies_publicas.sql#L4)

La galería valida que cada ruta pertenezca al meliponario abierto, solicita enlaces breves al Storage configurado y muestra miniaturas y ampliación en un diálogo accesible. Se distinguen lista vacía, permiso denegado, enlace vencido, objeto no disponible, fallo de lectura y formato inválido cuando la respuesta permite identificar la causa. Los archivos se mantienen en memoria durante la consulta de la ficha y el reintento solicita nuevos enlaces.

Queda confirmar esas funciones y políticas en el despliegue con dos trabajadores de prueba. Si faltan, se necesita desplegar `obtener_solicitud_basica_territorial(uuid)` con `imagenes` y la política autenticada que usa `private.imagen_revision_basica(text)`. La galería pública y el bucket privado no requieren ampliación de acceso. [Diagnóstico SQL de solo lectura](DIAGNOSTICO_FOTOS_REVISION.sql)

## Archivos y líneas de referencia

| Área | Archivos y líneas |
| --- | --- |
| Menú y cuadros locales | `src/components/ClientNavigation.jsx:74–116, 192–225`, `src/styles/kaabmap.css:88–160, 220–235`, `src/pages/FieldReviews/FieldReviewsPage.css:1–16`, `src/pages/Owner/OwnerPage.css:1–25`, `OwnerPhotos.jsx:219–224`, `OwnerMeliponariosPage.jsx:315–316` y `RealSubmission.jsx:35` en el directorio de propietario |
| Componentes comunes | `src/components/WorkspaceHeader.jsx:1–9`, `AccessState.jsx:1–24`, `RecordDetails.jsx:1–14` y `src/styles/kaabmap.css:178–204` |
| Sesión y seguridad | `src/App.jsx:90–102, 140–154`, `src/features/auth/sesionSegura.mjs:15–22`, `src/pages/Security/SessionCheck.jsx:1–22` y `MfaPage.jsx:90–174`, `src/pages/Profile/ProfilePage.jsx:12–20, 142–146` |
| Administración de usuarios, bajas y catálogos | `src/pages/AdminUsers/AdminUsersPage.jsx:130–153`, `src/pages/AdminDeactivations/AdminDeactivationsPage.jsx:14–20, 94–133`, `src/pages/AdminProducts/AdminProductsPage.jsx:105–108, 135–140`, `src/pages/AdminSpecies/AdminSpeciesPage.jsx:92–97, 140–146` |
| Territorio, equipos y períodos | `src/pages/AdminCoverage/AdminCoveragePage.jsx:29–34, 215–233, 424–464`, `src/pages/AdminAssignments/AdminAssignmentsPage.jsx:184–199, 319–381`, `src/pages/WorkTeams/WorkTeamsPage.jsx:139–180, 272–307`, `src/features/territory/territoryApi.mjs:176–192` y `workTeamsApi.mjs:101–111` |
| Solicitudes, fichas y fotos | `src/pages/FieldReviews/FieldReviewsPage.jsx:27–31, 94–151`, `ReviewPhotos.jsx:1–80`, `src/features/fieldReviews/fotosRevision.mjs:1–47` y `src/features/territory/territoryApi.mjs:222–235` |
| Agenda e historial técnico | `src/pages/VisitAgenda/VisitAgendaPage.jsx:37–288`, `src/features/visits/fechasVisita.mjs:35–50`, `src/pages/TechnicalAssignments/SeguimientosPanel.jsx:11–77`, `TechnicalAssignmentsPage.jsx:99–187`, `VisitWorkflow.jsx:150–178`, `FichaTecnicaDetalle.jsx:29–55` y `GaleriaEvidencias.jsx:24` |
| Reportes | `src/pages/Audit/AuditPage.jsx:22–28, 163–166`, `AuditPage.css:1–12`, `src/pages/Reports/ReportsPage.jsx:10–31`, `src/pages/Research/ResearchDashboardPage.jsx:42–49, 143–148`, `src/components/ReportPresentation.css:1–8` y `src/features/reports/reportPdf.mjs:35–46` |
| Lenguaje de interfaz | `src/pages/Owner/OwnerMeliponariosPage.jsx:54–105, 250–315`, `EstadoOperativo.jsx:60`, `RevisionRegistro.jsx:33`, `src/features/ownerMeliponarios/registroSupabase.mjs:18–19, 97, 163–174`, `publicacionSupabase.mjs:56–70`, `fotosSupabase.mjs:15–16, 126`, `src/features/adminDeactivations/bajasApi.mjs:53` y `src/features/technicalAssignments/technicalAssignmentsApi.mjs:13` |

Se aplicaron las recomendaciones de Modern Web Guidance sobre diálogos nativos con nombre accesible y Escape, apertura modal con fondo inerte, foco inicial y de retorno, desplazamiento contenido y adaptación al ancho disponible. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)

## Comprobaciones y alcance

- El recorrido de Chromium usa la aplicación y los servicios HTTP locales con datos fabricados. Comprueba los enlaces y estados activos de los seis roles, los cierres de sesión y las rutas directas, la paginación pública, los diálogos de propietario, revisión y agenda, y el acceso a fotos con varios resultados. También genera PDF y Excel desde los reportes de administración, investigación, coordinación y trabajo de campo. Consulta [la matriz de pruebas](PRUEBAS_POR_ROL.md).
- Pasaron 554 pruebas automatizadas, lint y build. Lint conserva cinco avisos anteriores y Vite mantiene el aviso por tamaño del paquete principal. Chromium generó ocho archivos y comprobó sus firmas.
- Capturas con datos de prueba: [Auditoría en escritorio](capturas-correcciones/auditoria-escritorio.png), [confirmación de propietario](capturas-correcciones/cliente-dialogo-movil.png), [fotografía de revisión básica](capturas-correcciones/revision-fotografia-movil.png) e [historial de agenda](capturas-correcciones/agenda-historial-movil.png).
- Pendientes con cuentas reales: contratos y políticas del despliegue, visibilidad tras resolver una revisión básica y recorridos con datos operativos reales autorizados. La matriz enumera las acciones de escritura y vistas secundarias que todavía requieren esos datos. Sigue abierto el pendiente de reasignación técnica del [bloque 5](LEEME_BLOQUE_05.md).

## Comandos exactos de Git Bash

```bash
git status --short --branch
git branch --show-current
npm run lint
npm run build
node --test --test-isolation=none tests/*.test.mjs
node herramientas/pruebas-correcciones.mjs
git diff --check
```

Después de revisar los cambios, prepara únicamente los archivos de esta entrega.

```bash
git add -- docs/DIAGNOSTICO_FOTOS_REVISION.sql docs/LEEME_CORRECCIONES.md docs/PLAN_REDISENO.md docs/PRUEBAS_POR_ROL.md \
  docs/capturas-correcciones/agenda-historial-movil.png docs/capturas-correcciones/auditoria-escritorio.png \
  docs/capturas-correcciones/cliente-dialogo-movil.png docs/capturas-correcciones/revision-fotografia-movil.png herramientas/pruebas-correcciones.mjs \
  src/App.jsx src/components/AccessState.jsx src/components/ClientNavigation.jsx src/components/RecordDetails.jsx \
  src/components/ReportPresentation.css src/components/WorkspaceHeader.jsx src/features/adminDeactivations/bajasApi.mjs \
  src/features/auth/sesionSegura.mjs src/features/fieldReviews/fotosRevision.mjs src/features/ownerMeliponarios/fotosSupabase.mjs \
  src/features/ownerMeliponarios/publicacionSupabase.mjs src/features/ownerMeliponarios/registroSupabase.mjs src/features/reports/reportPdf.mjs \
  src/features/technicalAssignments/technicalAssignmentsApi.mjs src/features/territory/territoryApi.mjs src/features/territory/workTeamsApi.mjs \
  src/features/visits/fechasVisita.mjs src/features/visits/visitasApi.mjs src/pages/AdminAssignments/AdminAssignmentsPage.css \
  src/pages/AdminAssignments/AdminAssignmentsPage.jsx src/pages/AdminCoverage/AdminCoveragePage.jsx \
  src/pages/AdminDeactivations/AdminDeactivationsPage.jsx src/pages/AdminProducts/AdminProductsPage.jsx src/pages/AdminSpecies/AdminSpeciesPage.jsx \
  src/pages/AdminUsers/AdminUsersPage.jsx src/pages/Audit/AuditPage.css src/pages/Audit/AuditPage.jsx src/pages/FieldReviews/FieldReviewsPage.css \
  src/pages/FieldReviews/FieldReviewsPage.jsx src/pages/FieldReviews/ReviewPhotos.jsx src/pages/Owner/EstadoOperativo.jsx \
  src/pages/Owner/OwnerMeliponariosPage.jsx src/pages/Owner/OwnerPage.css src/pages/Owner/OwnerPhotos.jsx src/pages/Owner/RealSubmission.jsx \
  src/pages/Owner/RevisionRegistro.jsx src/pages/Profile/ProfilePage.jsx src/pages/Reports/ReportsPage.jsx \
  src/pages/Research/ResearchDashboardPage.jsx src/pages/Security/MfaPage.jsx src/pages/Security/SessionCheck.jsx \
  src/pages/TechnicalAssignments/ConsultaVisitaTecnica.jsx src/pages/TechnicalAssignments/FichaTecnicaDetalle.jsx \
  src/pages/TechnicalAssignments/GaleriaEvidencias.jsx src/pages/TechnicalAssignments/SeguimientosPanel.jsx \
  src/pages/TechnicalAssignments/TechnicalAssignmentsPage.jsx src/pages/TechnicalAssignments/VisitWorkflow.jsx \
  src/pages/VisitAgenda/VisitAgendaPage.jsx src/pages/WorkTeams/WorkTeamsPage.css src/pages/WorkTeams/WorkTeamsPage.jsx src/styles/kaabmap.css \
  tests/cronologiaCorrecciones.test.mjs tests/fotosRevision.test.mjs tests/mfa.test.mjs tests/ownerFotos.test.mjs tests/ownerPublicacion.test.mjs \
  tests/territoryCoverage.test.mjs
git diff --cached --check
git diff --cached --stat
```

Publica manualmente después de verificar el área preparada.

```bash
git commit -m "Unificar la interfaz y corregir los flujos de KaabMap"
git push origin administracion-usuarios
```
