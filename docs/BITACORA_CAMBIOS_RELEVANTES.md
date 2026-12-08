# Bitácora de cambios relevantes de KaabMap

Continuación técnica de la bitácora académica. Se consultó `Bitacora de actividades.docx` como referencia histórica para ubicar el trabajo previo de revisión, reportes, MFA, catálogos y auditoría. Las entradas siguientes están preparadas para incorporarse al informe técnico.

## 7 de diciembre de 2026 — Recuperación por correo, foto y audio en el editor de especies

La pestaña Contraseña del directorio generaba un enlace que el administrador debía copiar y entregar, porque la acción `reset_password` de `admin-accounts` devuelve `resetLink` sin enviar correo. Ahora relee el correo de acceso de la cuenta, comprueba que coincida con el mostrado y solicita `resetPasswordForEmail` con retorno a `/reset-password` del origen actual. El titular define su contraseña desde el enlace del correo. La sesión administrativa no se abre, no se modifica y no recibe contraseñas. El aviso distingue aceptación del servicio y entrega en el buzón. No se implementó el cambio directo de contraseña de otra cuenta: el frontend no tiene un contrato desplegado verificado para esa operación.

Crear especie y Editar especie incluyen la foto de la abeja y un audio de pronunciación con previsualización, sustitución, retirada y conservación del archivo actual. Los nombres y los medios se guardan en una sola operación. Primero se escriben los nombres y después se sube cada archivo a `kaabmap-especies/especies/<id>/` y se asocia con `admin_actualizar_multimedia_especie`. Si la asociación falla después de crear o editar, el formulario se bloquea, informa qué se guardó y no repite el alta. El contrato admite un audio por especie; ese archivo puede contener las pronunciaciones del nombre maya, común y científico.

La ficha pública muestra cada especie con la foto circular, que se amplía en un diálogo, un botón de pronunciación con un solo reproductor activo y los conteos de cajas tecnificadas y jobones con iconos. Si Auth devuelve un enlace vencido o ya usado, la aplicación abre la pantalla de recuperación con el aviso correspondiente. El rechazo de una respuesta de retiro en Solicitudes de baja ahora nombra el campo incompatible para revisarlo con backend.

Se agrupó como corrección visual el espaciado de los bloques de detalle en Solicitudes de baja, asignaciones técnicas, períodos de zona y el historial de Equipos. La verificación se hizo en Chromium con un servidor local de datos fabricados. Falta comprobar la recepción real del correo, la URL de retorno autorizada en Auth y la carga de archivos con un administrador AAL2 en el entorno de pruebas. [Editor de especies](../src/pages/AdminSpecies/AdminSpeciesPage.jsx), [servicio de especies](../src/features/adminSpecies/especiesApi.mjs), [recuperación de cuentas](../src/services/adminUsersService.js), [pruebas](../tests/adminSpecies.test.mjs).

## 7 de diciembre de 2026 — Aprobación básica con galería autorizada

El formulario de revisión del trabajador bloqueaba solicitudes válidas porque comprobaba fotografías en un modelo de detalle que no incluía ese arreglo. La galería privada ya consultaba un servicio separado, limitado al trabajador que había tomado la solicitud.

El formulario y la galería usan una sola lectura autorizada. La interfaz distingue fotos verificadas y galería vacía de una lectura pendiente, denegada o fallida. Conserva la confirmación de los cuatro puntos, el comentario y la decisión del revisor. La aprobación básica mantiene el registro fuera de la publicación hasta que se cumplan los requisitos posteriores.

La prueba de reglas cubre cero, una y cinco fotografías, seis fuera de límite, archivos no disponibles y cambio de revisor. El recorrido de Chromium conservó los identificadores desde el alta y la carga de una foto hasta la devolución, el reenvío y la aprobación básica. Comprobó una escritura pese al doble clic, la ausencia de publicación y la primera visita programada y reprogramada por el trabajador. Pendiente comprobar la integración autenticada y el intercambio con la aplicación de campo. [Pantalla de revisión](../src/pages/FieldReviews/FieldReviewsPage.jsx), [lectura de fotografías](../src/pages/FieldReviews/useReviewPhotos.js), [prueba de aprobación](../tests/aprobacionBasica.test.mjs), [seguimiento](REVISION_INTEGRAL_ROLES.md#seguimiento-del-cierre-del-7-de-diciembre-de-2026).

## 7 de diciembre de 2026 — Medios de especies y comprobación de contratos de integración

El catálogo web permitía administrar nombres y estado. Se agregó la selección, previsualización, sustitución y retirada de imágenes y audio mediante las rutas y límites del contrato de especies. Las asociaciones validadas se leen en la ficha pública. Una respuesta de asociación incierta exige volver a consultar y los archivos desasociados quedan para la política de limpieza programada. Las pruebas del adaptador validaron las operaciones con datos fabricados, incluidas las restricciones de sesión, formato y ruta.

Se cotejaron las migraciones de reasignación y bajas contra la referencia remota. Se retiró el atajo de una RPC eliminada y se preparó el contrato transaccional para su sustitución. La lectura pública por HTTP confirmó que el endpoint de retiro todavía devuelve `404 PGRST202` en la consulta anónima realizada. La aprobación conserva su guardia de versión. Queda repetir con cuentas de prueba la gestión de medios, los efectos de retiro y la auditoría. [Catálogo](../src/pages/AdminSpecies/AdminSpeciesPage.jsx), [adaptador](../src/features/adminSpecies/especiesApi.mjs), [pruebas de medios](../tests/adminSpecies.test.mjs), [dependencias](REVISION_INTEGRAL_ROLES.md#fallos-exclusiones-e-integraciones).

## 7 de diciembre de 2026 — Acceso al manual web desde administración

Se incorporó una entrada en el menú del administrador general con una vista para el manual de la plataforma. La interfaz comprueba que el recurso estático sea un PDF antes de mostrar **Ver manual** y **Descargar PDF**. Si el documento falta o la URL devuelve HTML, muestra el aviso de publicación pendiente. El PDF definitivo se incorporará en la ruta pública documentada y será accesible por URL directa.

Chromium comprobó el acceso por rol, el estado pendiente, la apertura y la descarga. Se compararon los bytes descargados con el PDF fabricado y el archivo se descartó. La prueba de Node distingue un PDF servido íntegro o por rango de contenido HTML o inexistente. El archivo editorial queda pendiente de entrega. [Vista](../src/pages/AdminManual/AdminManualPage.jsx), [pruebas](../tests/manualUsuario.test.mjs), [guía de publicación](MANUAL_USUARIO.md).

## 7 de diciembre de 2026 — Galería pública e inventario de investigación

El visitante puede ampliar las fotografías y recorrerlas en un diálogo con teclado. Cuando caduca una firma o falla un archivo, las fotografías restantes siguen disponibles y se puede volver a consultar. El adaptador valida que la firma corresponda al objeto solicitado. El investigador puede renovar una consulta vencida aunque el servicio mantenga su identificador, conservando los filtros activos.

Chromium comprobó la galería de tres imágenes, Tab, Escape y retorno del foco, y recuperó la carga después de una firma vencida y un fallo de servicio simulados. También recorrió una instantánea fabricada de 251 filas que ocupa dos páginas de servicio. Comparó el mapa con los filtros y descargó PDF y Excel con una selección de dos filas de páginas distintas. La autorización del inventario y las firmas reales quedan para el ambiente de pruebas. [Galería](../src/features/publicMeliponarios/PublicGallery.jsx), [servicio público](../src/features/publicMeliponarios/publicApi.mjs), [inventario](../src/pages/Research/ResearchDashboardPage.jsx), [prueba en Chromium](../herramientas/pruebas-correcciones.mjs).

## 7 de diciembre de 2026 — Gestión de cuentas y trazabilidad de cambios

La aplicación distingue los errores HTTP de sesión, permiso y servicio de `admin-accounts`. Un error de servicio posterior a una escritura requiere consultar la cuenta antes de repetirla. En el entorno aislado se creó, editó, desactivó y volvió a consultar una cuenta fabricada, se comprobaron las restricciones de la cuenta propia y se generó un enlace de recuperación simulado. El caso de correo perdió la respuesta después del cambio y recuperó el valor persistido con una lectura. La bitácora se verificó con dos actores, cursor entre páginas, comentario extenso en el detalle y 53 coincidencias filtradas descargadas en ambos formatos.

Los resultados provienen de Chromium y del adaptador con servicios simulados. Queda verificar las políticas de permisos, el origen permitido de la función, el envío de correo y la generación real de auditoría con cuentas autorizadas. [Adaptador de cuentas](../src/features/adminUsers/adminAccountsApi.mjs), [pruebas](../tests/adminAccounts.test.mjs), [diagnóstico actualizado](REVISION_INTEGRAL_ROLES.md#continuación-de-las-verificaciones-del-7-de-diciembre-de-2026).

Los perfiles de los cinco roles se probaron con edición, descarte, alta, sustitución y retirada de fotografía dentro del entorno local. Ante un fallo simulado después de guardar, el formulario exige releer antes de permitir otra escritura. La relectura recuperó el dato persistido con una sola escritura. Al pasar de Cliente A a Cliente B se comprobó la limpieza de datos e imagen. [Perfil](../src/pages/Profile/ProfilePage.jsx), [adaptador](../src/features/profile/profileApi.mjs), [regresión de navegador](../herramientas/pruebas-correcciones.mjs).

## 7 de diciembre de 2026 — Solicitud de baja del propietario

El formulario de revisión admite un motivo de 10 a 1000 caracteres para un meliponario activo. Un resultado incierto impide reenviar la operación inmediatamente y una solicitud pendiente duplicada recibe un mensaje específico. El ensayo con Chromium conservó el identificador del meliponario desde el borrador hasta la visita y la solicitud de baja. La bandeja del administrador mostró el motivo original. Queda pendiente recibir una lectura autorizada para que el titular consulte la resolución y comprobar el retiro público con H05. [Formulario](../src/pages/Owner/RevisionRegistro.jsx), [aceptación y contrato](REVISION_INTEGRAL_ROLES.md#contrato-de-seguimiento-para-la-baja-del-propietario).

## 7 de diciembre de 2026 — Integración del PDF definitivo del manual

Se incorporó el archivo entregado al directorio público del frontend y se reutilizó el acceso administrativo existente. El original, la copia pública y el resultado de la compilación tienen los mismos 7 242 462 bytes y el mismo SHA-256. El documento compilado se procesó completo con un lector PDF que renderizó sus 76 páginas. Vite Preview respondió con un PDF íntegro y admitió la lectura por rango.

Chromium confirmó que la vista con una sesión administrativa simulada habilita **Ver manual** y **Descargar PDF** cuando el archivo está disponible, descarga exactamente los mismos bytes y conserva el aviso de publicación pendiente ante ausencia o una respuesta HTML. La integración está verificada localmente y su publicación queda para el despliegue autorizado del frontend. [Archivo integrado](../public/documentos/manual-usuario-kaabmap.pdf), [regresión de navegador](../herramientas/pruebas-correcciones.mjs), [guía](MANUAL_USUARIO.md).
