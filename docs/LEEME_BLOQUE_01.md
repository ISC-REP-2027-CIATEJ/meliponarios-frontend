# Bloque 1 · Diseño común y navegación lateral

La navegación principal se abre desde Menú y se superpone a la página desde el borde izquierdo. Usa los colores bosque y crema de KaabMap en el panel, una jerarquía común de títulos y enlaces, y el mismo patrón en escritorio y móvil. Las secciones se muestran cuando contienen accesos del visitante o del rol activo.

Mapa pasa al grupo Meliponarios y conserva `#mapa` y los enlaces dentro de Explorar. Cuenta de la barra lateral incluye Seguridad de la cuenta. El encabezado conserva el avatar circular y muestra nombre, rol y correo al abrirlo, con las acciones Editar perfil y Cerrar sesión.

Administración general tiene enlaces separados a Directorio de usuarios y Crear cuenta. El segundo monta el formulario administrativo existente después de validar el acceso y cargar los roles. Cerrar el formulario vuelve al directorio, que consulta la lista actualizada. La ruta de alta reutiliza las validaciones, las confirmaciones y el tratamiento del enlace de configuración del formulario original.

## Archivos y líneas

| Archivo | Líneas | Cambio |
| --- | --- | --- |
| [index.html](../index.html#L2) | 2 | Idioma español de México para tecnologías de asistencia. |
| [ClientNavigation.jsx](../src/components/ClientNavigation.jsx#L26) | 26–70, 73–117, 119–190, 192–222 | Grupos por rol, estado activo, diálogo lateral, menú de cuenta y encabezado común. |
| [navigationRoute.js](../src/components/navigationRoute.js#L3) | 3 | Contexto de la ruta que aceptó la aplicación. |
| [App.jsx](../src/App.jsx#L43) | 10–11, 43, 56–63, 179–180 | Reconocimiento del alta y contexto de navegación alimentado por el enrutamiento existente. |
| [adminUsersModel.mjs](../src/features/adminUsers/adminUsersModel.mjs#L2) | 2 | Ruta `#administracion/usuarios/crear`. |
| [AdminUsersPage.jsx](../src/pages/AdminUsers/AdminUsersPage.jsx#L39) | 19–44, 82–92, 127–134, 152–155 | Apertura autorizada del formulario, regreso al directorio y retiro de accesos duplicados. |
| [Icon.jsx](../src/pages/Explore/Icon.jsx#L11) | 11–13 | Iconos de menú, alta y seguridad. |
| [MapPage.css](../src/pages/Map/MapPage.css#L64) | 64–67 | Altura del mapa móvil ajustada al encabezado. |
| [kaabmap.css](../src/styles/kaabmap.css#L94) | 94–174, 197–204 | Tamaños, verdes, contraste de foco, estado activo, desplazamiento interno y adaptación móvil. |

## Recomendaciones aplicadas

- `<dialog>` con `showModal()`, nombre accesible y cierre visible. El diálogo ocupa la capa superior del navegador y vuelve inerte el contenido de fondo. Acepta Escape y clic exterior, y devuelve el foco a Menú al cerrar. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance/blob/main/skills/modern-web-guidance/guides/ui-components/navigation-drawer.md)
- Navegación semántica con listas y enlaces, `aria-current` en el destino activo y `aria-expanded` en los botones. Los controles reutilizan `:focus-visible` y la transición de entrada solo se habilita con `prefers-reduced-motion: no-preference`.

## Comprobaciones

- `npm run lint` terminó sin errores. Hay avisos previos en los demos y en módulos existentes.
- `npm run build` generó `dist/`. Vite avisó del tamaño de un paquete superior a 500 kB.
- `node --test --test-isolation=none 'tests/*.test.mjs'` pasó las 533 pruebas. El aislamiento por proceso requiere permisos de creación de procesos en este entorno.
- En Chromium a 1280 y 320 px se verificaron el ancho del contenido con el panel abierto, el recorrido con teclado, el foco visible, Escape, el clic exterior, el movimiento reducido y la ruta pública del mapa. Las sesiones simuladas de los cinco roles permitieron comprobar sus enlaces, el avatar y el menú de cuenta. El alta abrió el formulario y volvió al directorio con Escape. La ruta directa mostró Acceso restringido en una sesión de Cliente.
- Queda pendiente la comprobación con cuentas de Supabase y el envío de un alta real.

## Revisión local en Git Bash

```bash
cd ~/proyectos/meliponarios-frontend
git status --short --branch
npm run dev
```

1. En Explorar y Mapa, abre Menú con teclado. Recorre los enlaces con Tab y Mayús+Tab, confirma el foco visible y pulsa Escape. El foco debe volver a Menú. Comprueba el cierre con el botón o al tocar fuera.
2. A 320 px y en escritorio, confirma que el contenido conserva su ancho y que la lista lateral puede desplazarse. Emula movimiento reducido y vuelve a abrirla.
3. Con cuentas de prueba, comprueba las opciones de administración general, investigación, coordinación, trabajo de campo y cliente. En Cuenta abre Seguridad de la cuenta. En el encabezado verifica el avatar y las dos acciones de cuenta.
4. Como administrador, abre Directorio de usuarios y Crear cuenta desde la barra lateral. Comprueba que el formulario solicita los mismos campos y confirmaciones y que al cerrarlo reaparece el directorio. Con un rol no administrativo abre directamente `#administracion/usuarios/crear` y comprueba que se restringe el acceso.

## Preparación y publicación manual

```bash
git status --short --branch
git add -- index.html src/App.jsx src/components/ClientNavigation.jsx src/components/navigationRoute.js src/features/adminUsers/adminUsersModel.mjs src/pages/AdminUsers/AdminUsersPage.jsx src/pages/Explore/Icon.jsx src/pages/Map/MapPage.css src/styles/kaabmap.css docs/PLAN_REDISENO.md docs/LEEME_BLOQUE_01.md
git diff --cached --check
git diff --cached --stat
git commit -m "Implementa navegación lateral común de KaabMap"
git push origin administracion-usuarios
```

El commit guarda los cambios localmente. El push publica la rama `administracion-usuarios` en `origin`.
