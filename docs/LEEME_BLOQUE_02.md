# Bloque 2 · Inicio, filtros y tarjetas de meliponarios

Inicio conserva la búsqueda y los filtros de municipio y localidad. Cambiar el municipio limpia la localidad anterior. Los botones Miel, Visitas y Ambos son el control de oferta en Inicio. Vuelve a pulsar el botón seleccionado para quitar solo ese filtro o usa Limpiar filtros para restablecer la búsqueda completa. Más filtros aparece cuando el catálogo ofrece opciones de especie o registros con productos publicados.

La verificación técnica deja de ser un control visible en Inicio. La consulta pública sigue aplicando los requisitos de publicación y excluyendo registros no verificados o fuera de operación. El encabezado, la barra lateral y los controles de la pantalla Mapa conservan su comportamiento del Bloque 1.

Los resultados aparecen antes de la vista previa del mapa, en secciones como «Meliponarios en Valladolid» que se forman con los registros públicos devueltos por la consulta. Una ficha pública sin municipio informado se presenta en una sección propia. Cada tarjeta usa una fotografía disponible, nombre, ubicación breve y oferta, y toda su superficie enlaza con la ficha mediante el identificador público. Inicio muestra estados específicos para fotografías ausentes, fotografías que no cargan, búsquedas sin coincidencias y catálogos vacíos.

## Archivos y líneas

| Archivo | Líneas | Cambio |
| --- | --- | --- |
| [ExplorePage.jsx](../src/pages/Explore/ExplorePage.jsx#L28) | 28–70, 73–84, 96–151 | Agrupación de resultados, enlaces de tarjeta, exclusión del filtro oculto en Inicio, controles de oferta, estados y orden de secciones. |
| [ExplorePage.css](../src/pages/Explore/ExplorePage.css#L26) | 6, 26–57 | Foco visible, cuadrícula adaptable, proporción de las fotos y jerarquía de tarjeta. |
| [PublicBrowseControls.jsx](../src/features/publicMeliponarios/PublicBrowseControls.jsx#L48) | 48–71 | Filtros visibles en Inicio y disponibilidad de los controles adicionales. |
| [PublicBrowseControls.css](../src/features/publicMeliponarios/PublicBrowseControls.css#L9) | 9, 16 | Ajuste de línea de filtros en móviles y ocultación del panel plegado. |
| [PublicPhoto.jsx](../src/features/publicMeliponarios/PublicPhoto.jsx#L5) | 5–35 | Prioridad de la primera foto, solicitud diferida de las siguientes y estados de imagen. |
| [PLAN_REDISENO.md](PLAN_REDISENO.md#L6) | 6–7 | Entrega actual y seguimiento de mapa y paginación. |

## Recomendaciones aplicadas

- Un enlace HTML por tarjeta permite recorrer el catálogo con Tab y abrir una ficha con Enter. La cuadrícula CSS se adapta al ancho disponible y reserva espacio mediante `aspect-ratio`. El foco reutiliza el estilo común de KaabMap. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)
- La primera imagen del catálogo puede cargar de inmediato con prioridad alta. Las siguientes solicitan sus metadatos y firmas al acercarse al área visible mediante `IntersectionObserver` y conservan `loading="lazy"` para la descarga. El navegador que carezca de observador aún puede usar la carga diferida nativa de las imágenes. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)

## Comprobaciones

- `npm run lint` terminó sin errores, con los avisos existentes.
- `npm run build` generó `dist/` con el aviso de Vite por un paquete mayor de 500 kB.
- `node --test --test-isolation=none 'tests/*.test.mjs'` pasó las 533 pruebas, incluidas las de catálogo público e inventario.
- En Chromium a 320 y 1280 px se comprobó la cuadrícula, el foco y la apertura de la ficha correcta con Enter. Con respuestas simuladas del catálogo se ejercitaron los filtros de oferta, municipio y localidad, la búsqueda, los filtros opcionales, la exclusión de registros no publicables, el catálogo vacío y los estados de foto ausente o fallida. También se observó que una tarjeta lejana solo solicitó los metadatos y la foto al desplazarse hasta ella.
- Queda pendiente el contraste con los datos y archivos del entorno real de Supabase.

## Revisión local en Git Bash

```bash
cd ~/proyectos/meliponarios-frontend
git status --short --branch
npm run dev
```

1. Abre Inicio a 320 px y en escritorio. Recorre los filtros y tarjetas con Tab y Mayús+Tab. Usa Enter en una tarjeta y compara el nombre de la ficha.
2. Prueba Miel, Visitas y Ambos, vuelve a pulsar la selección activa y usa Limpiar filtros. Cambia de municipio tras elegir una localidad y verifica que se restablece. Busca un término sin coincidencias y usa Ver todos.
3. Con el panel Red abierto, recarga al principio de un catálogo con varias filas. Desplázate hasta una tarjeta lejana y revisa la solicitud de `listar_imagenes_meliponario` seguida de la descarga de la imagen. Si una ficha carece de foto pública, verifica el mensaje que ocupa su lugar.

## Preparación y publicación manual

```bash
git status --short --branch
git add -- src/features/publicMeliponarios/PublicBrowseControls.css src/features/publicMeliponarios/PublicBrowseControls.jsx src/features/publicMeliponarios/PublicPhoto.jsx src/pages/Explore/ExplorePage.css src/pages/Explore/ExplorePage.jsx docs/PLAN_REDISENO.md docs/LEEME_BLOQUE_02.md
git diff --cached --check
git diff --cached --stat
git commit -m "Rediseña Inicio y las tarjetas públicas de KaabMap"
git push origin administracion-usuarios
```

El commit guarda los cambios localmente. El push publica la rama `administracion-usuarios` en `origin`.
