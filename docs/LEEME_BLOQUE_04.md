# Bloque 4 · Presentación de reportes PDF y Excel

Auditoría, inventario e investigación, coordinación y trabajo de campo comparten una plantilla de exportación verde y crema. Los exportadores siguen usando jsPDF, DejaVu Sans y write-excel-file. Las filas, columnas, cálculos, filtros, períodos y alcances proceden de los modelos existentes. También se conservan las validaciones de acceso, cancelación y límites de exportación.

En PDF, la cabecera identifica el reporte, el rol y los avisos de ejemplo o de archivo parcial según corresponda. Se diferencian los indicadores, filtros y tablas. Cada tabla repite sus encabezados al continuar y distribuye las filas extensas entre páginas. Las figuras mantienen su proporción y las páginas muestran número y total. Auditoría conserva sus seis columnas y el detalle resumido.

Excel reúne los metadatos de consulta en su hoja Consulta. Las tablas tienen título, encabezado congelado, filas alternadas, ajuste de texto y altura estimada. Las cifras que el modelo entrega como números siguen siendo numéricas, incluido el cero. Las fechas mantienen su representación original y los textos que parecen fórmulas siguen siendo texto. Las figuras se colocan en su propia hoja con espacio reservado. Excel limita el alto de una fila a 409 puntos. Para celdas excepcionalmente extensas puede verse el valor completo en la barra de fórmulas o en el PDF.

Las pantallas usan encabezados, estados y botones de descarga comunes. Los controles y diálogos nativos conservan el teclado y la gestión de foco, y las tablas anchas permiten desplazamiento horizontal dentro de una región enfocada.

## Archivos y líneas

| Archivo | Líneas | Cambio |
| --- | --- | --- |
| [reportTheme.mjs](../src/features/reports/reportTheme.mjs#L1) | 1–4 | Paleta de exportación compartida. |
| [reportPdf.mjs](../src/features/reports/reportPdf.mjs#L13) | 1–169 | Tipografía, cabecera, indicadores, tablas, paginación, figuras y pie. |
| [reportExcel.mjs](../src/features/reports/reportExcel.mjs#L3) | 3–50 | Tipos de celda, ajuste de altura, filas alternadas y anclaje de figuras. |
| [exportarAuditoria.mjs](../src/features/audit/exportarAuditoria.mjs#L6) y [pdfAuditoria.mjs](../src/features/audit/pdfAuditoria.mjs#L4) | 1–16 y 1–19 | Consulta, seis columnas y aviso de parcialidad. |
| [exportarInventario.mjs](../src/features/research/exportarInventario.mjs#L27) | 22–104 | Resumen, inventario, consulta y gráficas. |
| [exportarReporteCoordinador.mjs](../src/features/visits/exportarReporteCoordinador.mjs#L27) | 19–92 | Reportes de los dos roles y tablas complementarias. |
| [ReportDownloadButtons.jsx](../src/components/ReportDownloadButtons.jsx#L3) y [ReportPresentation.css](../src/components/ReportPresentation.css#L1) | 1–12 y 1–30 | Formatos de descarga y presentación web común. |
| [AuditPage.jsx](../src/pages/Audit/AuditPage.jsx#L167) y [AuditPage.css](../src/pages/Audit/AuditPage.css#L17) | 167–236 y 17, 54–55 | Filtros, estados y tabla de auditoría. |
| [ResearchDashboardPage.jsx](../src/pages/Research/ResearchDashboardPage.jsx#L146) y [ResearchDashboardPage.css](../src/pages/Research/ResearchDashboardPage.css#L159) | 146–266 y 159 | Encabezado, filtros, tabla y diálogo de inventario. |
| [ReportsPage.jsx](../src/pages/Reports/ReportsPage.jsx#L23), [VisitReport.jsx](../src/pages/Reports/VisitReport.jsx#L114) y [CoordinatorVisitReport.css](../src/pages/VisitAgenda/CoordinatorVisitReport.css#L80) | 23, 114–246 y 80 | Reportes por rol, filtros y diálogo de descarga. |
| [auditoria.test.mjs](../tests/auditoria.test.mjs#L72), [auditoriaCorrecciones.test.mjs](../tests/auditoriaCorrecciones.test.mjs#L16), [reporteCoordinador.test.mjs](../tests/reporteCoordinador.test.mjs#L164) y [reportesRoles.test.mjs](../tests/reportesRoles.test.mjs#L138) | 72–94, 16–17, 164–167 y 138–139 | Aserciones de contenido y tipos adaptadas a la posición de los encabezados. |

## Recomendaciones aplicadas

- Controles nativos con blancos táctiles de al menos 44 px, grupos de acciones que ajustan su ancho y una región enfocada para desplazar tablas conservando su semántica. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)
- Encabezados de tabla persistentes, números alineados y colores de KaabMap con contraste en encabezados y estados.

## Muestras y comprobaciones

Los 12 archivos se generaron con los exportadores de KaabMap y datos fabricados. Están en [output/bloque-04.local](../output/bloque-04.local), que Git excluye por la regla existente para `*.local`.

| Muestra | Filas de detalle | Páginas PDF | Figuras |
| --- | ---: | ---: | ---: |
| Auditoría parcial | 36 de 38 | 5 | 0 |
| Auditoría vacía | 0 | 1 | 0 |
| Inventario | 36 | 19 | 18 |
| Coordinación | 37 | 13 | 7 |
| Trabajo de campo | 39 | 12 | 6 |
| Visitas vacías con contexto de cuenta | 0 | 4 | 0 |

- Comparé filas y criterios de los XLSX con sus modelos. Verifiqué conteos, tipos, ceros, texto que parece una fórmula, encabezados congelados y anclajes de imágenes.
- Rendericé los PDF con PyMuPDF. Verifiqué los límites de texto y la numeración en todas las páginas, y revisé visualmente cabeceras, continuaciones, figuras, acentos y reportes vacíos. En Excel inspeccioné vistas nativas de las tablas y las gráficas de los libros con datos.
- Probé el componente compartido de descarga en Chromium a 320 px. Los botones conservaron el ancho, el orden de foco y la activación por teclado. Queda pendiente recorrer las pantallas completas con cuentas reales de Supabase.
- Lint y build terminaron con avisos. Pasaron las 537 pruebas de Node.

## Revisión en Git Bash

```bash
cd ~/proyectos/meliponarios-frontend
git status --short --branch
npm run lint
npm run build
node --test --test-isolation=none 'tests/*.test.mjs'
npm run dev
```

Abre Reportes con cada rol autorizado. Aplica un período o filtros, contrasta el total de la pantalla con el PDF y la hoja de datos, y prueba el cuadro de exportación con Tab, Enter y Escape. Para comprobar una descarga parcial, revisa la muestra de auditoría.

## Commit y push manuales

```bash
git add -- src/features/reports/reportTheme.mjs src/features/reports/reportPdf.mjs src/features/reports/reportExcel.mjs src/features/audit/exportarAuditoria.mjs src/features/audit/pdfAuditoria.mjs src/features/research/exportarInventario.mjs src/features/visits/exportarReporteCoordinador.mjs src/components/ReportDownloadButtons.jsx src/components/ReportPresentation.css src/pages/Audit/AuditPage.jsx src/pages/Audit/AuditPage.css src/pages/Research/ResearchDashboardPage.jsx src/pages/Research/ResearchDashboardPage.css src/pages/Reports/ReportsPage.jsx src/pages/Reports/VisitReport.jsx src/pages/VisitAgenda/CoordinatorVisitReport.css tests/auditoria.test.mjs tests/auditoriaCorrecciones.test.mjs tests/reporteCoordinador.test.mjs tests/reportesRoles.test.mjs docs/PLAN_REDISENO.md docs/LEEME_BLOQUE_04.md
git diff --cached --check
git diff --cached --stat
git commit -m "Unifica la presentación de reportes PDF y Excel"
git push origin administracion-usuarios
```

El commit guarda los cambios localmente. El push publica la rama en `origin`.
