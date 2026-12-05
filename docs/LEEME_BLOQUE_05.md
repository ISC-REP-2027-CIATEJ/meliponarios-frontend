# Bloque 5 · Asignaciones, equipos y revisión funcional

## Reglas verificadas

Se leyeron las migraciones de `ciatej-backend` en `origin/main`, revisión `859f86c24d9e9ae3a4b2caa2be92581f4e347641`. En el entorno configurado, las lecturas anónimas del catálogo administrativo, integrantes, personal de zona y bandeja de revisión devolvieron HTTP 401 y código `42501`. La equivalencia entre ese despliegue y todas las migraciones, y las respuestas con sesión de cada rol, siguen pendientes de verificación.

| Contexto | Regla en las migraciones inspeccionadas |
| --- | --- |
| Membresía de equipo | `gestionar_miembro_grupo_trabajo` permite al administrador incorporar un trabajador activo a un equipo activo aun cuando carezca de cobertura. La operación registra membresía y auditoría. Una membresía abierta duplicada en el mismo equipo se rechaza, y el retiro cierra el período. |
| Cobertura territorial | Las asignaciones de zona tienen períodos propios. `admin_gestionar_grupo_trabajo` exige al coordinador responsable cobertura vigente en la zona del equipo. Al editar, conserva la zona original. `gestionar_asignacion_personal_zona` valida la cobertura del coordinador y el estado del trabajador. |
| Visita de un meliponario | `coord_asignar_visita_grupo` comprueba equipo, zona, membresía y cobertura vigentes, además del estado de la solicitud y el tipo de visita. Impide otra visita vigente del mismo meliponario. |
| Consulta y revisión de fichas | `obtener_formulario_tecnico` aplica reglas por rol y estado del formulario. Para el trabajador exige una visita asignada y cobertura vigente. Las RPC de revisión exigen un coordinador habilitado en la zona y una ficha enviada. Para resolverla, también verifican la identidad del revisor. |

Referencias de los contratos en el repositorio backend. [Responsable y membresía](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261116110000_responsable_y_permisos_grupos.sql#L56) · [Asignación territorial](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261115160000_interfaz_por_roles_y_desactivacion.sql#L58) · [Visita por equipo](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261129120000_coordinador_asigna_zona_grupo.sql#L152) · [Consulta de ficha](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261115190000_formulario_tecnico_multiopcion.sql#L164) · [Revisión](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261110200000_formulario_tecnico_visitas.sql#L585).

## Cambios y ubicaciones

| Archivo | Líneas | Cambio |
| --- | --- | --- |
| `src/features/territory/workTeamModel.mjs` | 1–41 | Nombres distinguibles, vigencia y detección de períodos contradictorios. |
| `src/features/territory/workTeamsApi.mjs` | 14–191 | Consultas independientes de integrantes y cobertura, comprobación del estado antes de guardar, sincronización territorial en una sola llamada con conteos devueltos por el servidor. |
| `src/features/territory/territoryApi.mjs` | 99–113 | Catálogo de períodos sin copias exactas y envío por las RPC administrativas existentes. |
| `src/pages/AdminAssignments/adminAssignmentsModel.mjs` | 1–34 | La disponibilidad considera rol de campo, cuenta activa y asignación vigente. El historial agrupa períodos por persona. |
| `src/pages/AdminAssignments/AdminAssignmentsPage.jsx` | 103–186, 220–244, 340–354 | Selectores por nombre, relectura antes de escribir y actualización después del éxito o del rechazo. |
| `src/pages/WorkTeams/WorkTeamsPage.jsx` | 37–138, 150–305 | Separa disponibilidad, membresía y cobertura. Muestra estado de cuenta y responsable, permite elegir la zona al crear y conserva el historial. |
| `src/pages/WorkTeams/WorkTeamsPage.css` | 1–37 | Colores comunes y controles adaptables con foco visible. |
| `src/pages/AdminCoverage/AdminCoverageMunicipal.jsx` | 5–21 | Restauración del foco en el diálogo reutilizado por equipos. |
| `src/features/technicalAssignments/visitWorkflow.mjs` | 18–94 | Lecturas con identidad de fila, detección de páginas repetidas y elegibilidad recibida del servidor. |
| `src/features/technicalAssignments/technicalAssignmentsApi.mjs`, `bandejaCoordinacion.mjs` (mismo directorio) | 18–34, 3–57 respectivamente | Conservan visitas canceladas y completadas. Ocultan acciones si los estados no coinciden. |
| `src/pages/TechnicalAssignments/TechnicalAssignmentsPage.jsx`, `VisitWorkflow.jsx` (mismo directorio) | 45–274, 35–175 respectivamente | Estados y acciones por rol, mensajes tras rechazos, formularios con nombres y confirmaciones nativas. |
| `tests/adminAssignmentsModel.test.mjs`, `tests/workTeams.test.mjs` | 61–70, 64–187 respectivamente | Perfiles activos e inactivos, vigencia, duplicados, cambios de estado, cobertura independiente, rechazos y resultados de sincronización. |
| `tests/technicalAssignments.test.mjs`, `tests/visitWorkflow.test.mjs`, `tests/ofertaReal.test.mjs` | 42–109, 58–94 y 79 respectivamente | Separación por rol, visitas completadas, candidatos y paginación de RPC. |
| `docs/DIAGNOSTICO_BLOQUE_05.sql` | 1–59 | Consultas de solo lectura para revisar funciones, permisos, cobertura y duplicados. |

La vista administrativa sigue separando a quienes ya tienen un período vigente de quienes aparecen disponibles para el alta. La regla de solapamiento del esquema está definida por persona y zona. La lista administrativa conserva su criterio preexistente de disponibilidad por persona. La incorporación a un segundo equipo sigue siendo posible cuando ese trabajador carece de una membresía abierta en el equipo seleccionado.

Se aplicaron las guías de diálogos y adaptación al dispositivo. Los diálogos nativos tienen título asociado, foco inicial, cierre con Escape y retorno al control de origen al cancelar. Los controles conservan el foco visible y el directorio se adapta a pantallas estrechas. Los estados de carga, éxito y error se anuncian con `status` o `alert`. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)

## Comprobación y pendientes

- Pasaron 549 pruebas automatizadas con datos fabricados sobre vigencia e historial, candidatos disponibles, membresía sin cobertura, duplicados, rechazos del servidor y separación de roles.
- Lint y build completaron con los avisos existentes (cinco de lint y uno por tamaño de paquetes de Vite). `git diff --check` terminó sin errores.
- Chromium con API simulada a 320 px. Se comprobó el ancho de Equipos, el diálogo con teclado, Escape y el retorno del foco, la edición de zona fija, el alta sin cobertura, el rechazo y la recarga, el alta y la finalización de cobertura por coordinación y el acceso restringido a Equipos para el trabajador.
- Queda probar los flujos completos con cuentas reales en un entorno de prueba y confirmar el contrato desplegado de `km_admin_catalogo_asignaciones`, `km_admin_asignar_zona` y `km_admin_finalizar_asignacion`, ausentes de la revisión inspeccionada. Ejecutar [el diagnóstico SQL de solo lectura](DIAGNOSTICO_BLOQUE_05.sql) en ese entorno para comparar firmas y permisos antes de probar operaciones.
- Pendiente de backend si se requiere cambiar de trabajador conservando exactamente la asignación de corrección. `coord_asignar_visita_tecnica` cancela y vuelve a crear en una transacción, pero su firma no recibe equipo ni tipo y el disparador puede inferir `seguimiento`. La interfaz omite ese atajo para corrección o tipo indeterminado y deja disponibles la cancelación y el alta explícita cuando proceden. El cambio necesario sería una reasignación atómica que valide y conserve el equipo y el tipo correspondiente. [Reasignación](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261116110000_responsable_y_permisos_grupos.sql#L220) · [Tipos y disparador](https://github.com/ISC-REP-2027-CIATEJ/ciatej-backend/blob/859f86c24d9e9ae3a4b2caa2be92581f4e347641/supabase/migrations/20261116130000_tipos_y_estado_visitas_tecnicas.sql).
- Si la regla de negocio cambia para exigir cobertura al incorporar integrantes, queda pendiente aplicarla en `gestionar_miembro_grupo_trabajo` y decidir cómo tratar las membresías existentes. El contrato inspeccionado permite la membresía sin cobertura y el frontend conserva ese flujo.

### Lista final con cuentas reales

- [ ] Administrador general. Crear un equipo con responsable vigente en la zona. Agregar a un trabajador activo sin cobertura, verificar que el alta queda solo en el equipo, retirar al integrante y consultar su historial. Probar una cuenta inactiva y finalizar un período territorial.
- [ ] Coordinador. Abrir su equipo y comprobar que aparece la cobertura por integrante. Asignar y finalizar cobertura, comprobar la elegibilidad para el tipo de visita y revisar una ficha enviada. Repetir con un equipo o zona ajenos para comprobar la denegación.
- [ ] Trabajador. Ver su propia visita y abrir la ficha cuando esté habilitada. Confirmar el rechazo al perder cobertura o acceder a una visita ajena, y que Equipos y Revisión están restringidos.

## Comandos en Git Bash

En la raíz del repositorio, la preparación de archivos queda separada para la revisión manual.

```bash
git status --short --branch
git branch --show-current
npm run lint
npm run build
node --test --test-isolation=none tests/*.test.mjs
git diff --check

git add -- docs/PLAN_REDISENO.md docs/LEEME_BLOQUE_05.md docs/DIAGNOSTICO_BLOQUE_05.sql \
  src/features/territory/territoryApi.mjs src/features/territory/workTeamModel.mjs src/features/territory/workTeamsApi.mjs \
  src/features/technicalAssignments/bandejaCoordinacion.mjs src/features/technicalAssignments/technicalAssignmentsApi.mjs src/features/technicalAssignments/visitWorkflow.mjs \
  src/pages/AdminAssignments/AdminAssignmentsPage.jsx src/pages/AdminAssignments/adminAssignmentsModel.mjs \
  src/pages/AdminCoverage/AdminCoverageMunicipal.jsx src/pages/TechnicalAssignments/TechnicalAssignmentsPage.jsx src/pages/TechnicalAssignments/VisitWorkflow.jsx \
  src/pages/WorkTeams/WorkTeamsPage.css src/pages/WorkTeams/WorkTeamsPage.jsx \
  tests/adminAssignmentsModel.test.mjs tests/ofertaReal.test.mjs tests/technicalAssignments.test.mjs tests/visitWorkflow.test.mjs tests/workTeams.test.mjs
git diff --cached --check
git diff --cached --stat
```

Después de revisar los cambios preparados, estos comandos quedan para la publicación manual.

```bash
git commit -m "Implementar el bloque 5 de asignaciones y equipos"
git push origin administracion-usuarios
```
