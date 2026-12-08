# Publicar el manual de usuario de KaabMap

La entrada **Manual de usuario** está al final del menú del administrador general. Abre `#administracion/manual-usuario` con los mismos controles de sesión, perfil activo y segundo factor que el resto del área. Mientras el PDF definitivo no esté publicado, la vista muestra **Manual pendiente de publicación**.

El PDF definitivo ya está incorporado en `public/documentos/manual-usuario-kaabmap.pdf`. La compilación local conserva los bytes del original. Su publicación en un sitio requiere desplegar esa compilación.

1. Coloca o reemplaza el manual definitivo en `public/documentos/manual-usuario-kaabmap.pdf`. Crea la carpeta `public/documentos` si hace falta. Usa un documento de ayuda compartible y revisa que los ejemplos y capturas carezcan de secretos y datos personales innecesarios.
2. Ejecuta `npm run build` y verifica que `dist/documentos/manual-usuario-kaabmap.pdf` contiene el documento final. Publica `dist` con la configuración habitual del frontend. Vite ajusta la URL de las acciones a la ruta base del despliegue.
3. Como administrador general con sesión verificada, abre la vista y prueba **Ver manual** y **Descargar PDF**. Comprueba que el servidor responde con `Content-Type: application/pdf` y que al descargar se obtiene el PDF, incluido tras reemplazar una edición anterior. Si el archivo ya existe en el sitio pero la interfaz sigue pendiente, verifica el nombre exacto y que el hosting entregue el archivo en esa URL.

El PDF es un recurso estático. Cualquier persona que conozca su URL puede abrirlo directamente. La fecha y versión se pueden incorporar cuando estén confirmadas para el documento definitivo.
