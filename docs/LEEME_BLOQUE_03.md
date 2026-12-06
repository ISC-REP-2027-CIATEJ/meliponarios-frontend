# Bloque 3 · Mapa y resultados sincronizados

Explorar reúne las tarjetas a la izquierda y el mapa interactivo a la derecha. En escritorio, el mapa permanece visible al recorrer las tarjetas. En móvil, los botones Tarjetas y Mapa alternan la vista. Ampliar mapa le da todo el ancho de la sección y Reducir mapa o Escape desde el panel devuelve la distribución normal.

La barra lateral conserva un acceso a Explorar. Los enlaces a `#mapa` abren la misma experiencia y muestran la vista del mapa en móvil. Las tarjetas del área conservan las secciones por municipio y la carga diferida del Bloque 2.

Al concluir un desplazamiento o cambio de zoom, se intersecta el área visible con la búsqueda y los filtros activos. La página vuelve a la primera cuando cambian los límites, el zoom o los filtros. Los límites repetidos se descartan y los recálculos usan el catálogo público que ya cargó la aplicación. La lista muestra hasta 20 tarjetas y el total refleja todas las coincidencias del área. El mapa dibuja esas coincidencias en todas las páginas. Cambiar de página solo actualiza la lista.

Un marcador individual abre la ficha correspondiente. Los grupos acercan el mapa y, cuando varios puntos siguen juntos, ofrecen un listado para abrir cada ficha. La capa de registros propios reutiliza la lectura local limitada a la cuenta Cliente y el enlace a su registro. Sus marcadores tienen borde punteado, pueden ocultarse desde Capas privadas y se excluyen del total, las tarjetas y los grupos públicos.

## Archivos y líneas

| Archivo | Líneas | Cambio |
| --- | --- | --- |
| [App.jsx](../src/App.jsx#L195) | 184–208 | Enrutamiento compartido para Explorar y el enlace compatible a `#mapa`. |
| [ClientNavigation.jsx](../src/components/ClientNavigation.jsx#L35) | 35–36, 64–85, 192–222 | Un acceso a la experiencia integrada y estado activo en ambas rutas. |
| [DetailPage.jsx](../src/pages/Detail/DetailPage.jsx#L17) | 17, 39 | Encabezado de la ficha con el acceso integrado. |
| [ExplorePage.jsx](../src/pages/Explore/ExplorePage.jsx#L74) | 29–71, 74–127, 154–191 | Agrupación, filtros, recuento, paginación y alternancia móvil. |
| [exploreResults.mjs](../src/pages/Explore/exploreResults.mjs#L1) | 1–19 | Comparación de áreas, inclusión geográfica y numeración de páginas. |
| [ExplorePage.css](../src/pages/Explore/ExplorePage.css#L55) | 11, 55–123 | Columnas adaptables, posición fija durante el recorrido, vista ampliada y controles móviles. |
| [MapPage.jsx](../src/pages/Map/MapPage.jsx#L10) | 10–97 | Panel integrado, ubicación opcional, estados y capa privada. |
| [MapCanvas.jsx](../src/pages/Map/MapCanvas.jsx#L11) | 11–47, 49–90, 103–174 | Eventos de Leaflet, capas separadas, marcadores agrupados y activación por teclado. |
| [MapPage.css](../src/pages/Map/MapPage.css#L16) | 16–28 | Estados del mapa, foco, lista del grupo y leyenda. |
| [OwnMapLayer.css](../src/pages/Map/OwnMapLayer.css#L1) | 1 | Marcadores privados reconocibles dentro de Explorar. |
| [exploreResults.test.mjs](../tests/exploreResults.test.mjs#L7) | 7–37 | Pruebas de límites, longitudes envueltas, eventos duplicados y numeración. |
| [PLAN_REDISENO.md](PLAN_REDISENO.md#L7) | 7–8 | Estado de los bloques 3 y 4. |

## Recomendaciones aplicadas

- Cuadrícula adaptable, `position: sticky` para el mapa en escritorio y unidades dinámicas de altura para ajustar el panel a la ventana. Se mantiene la instancia de Leaflet al cambiar de vista. [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)
- Botones nativos para alternar vistas y páginas, `aria-current` en la página seleccionada y foco visible. El cambio de página devuelve el foco al título de resultados. El enlace Ir al mapa permite llegar al panel desde los resultados.

## Comprobaciones

- `npm run lint` terminó sin errores, con avisos existentes.
- `npm run build` generó `dist/` con un aviso de Vite por un paquete superior a 500 kB.
- `node --test --test-isolation=none 'tests/*.test.mjs'` pasó las 537 pruebas.
- Chromium a 1280 y 320 px, con un catálogo simulado, comprobó el mapa fijo en escritorio, el zoom y el desplazamiento, los filtros combinados y la paginación de 20, 20 y 6 tarjetas sin alterar el mapa. Se verificaron la alternancia móvil, `#mapa`, la apertura de fichas con teclado y el regreso del foco al cerrar un grupo con Escape. Una sesión simulada de Cliente confirmó que el borrador propio puede mostrarse, ocultarse y abrirse sin entrar al total público.
- Queda pendiente la revisión con el catálogo y las cuentas reales de Supabase.

## Revisión local en Git Bash

```bash
cd ~/proyectos/meliponarios-frontend
git status --short --branch
npm run dev
```

1. Abre Explorar. En escritorio desplázate por las tarjetas, mueve el mapa y usa Acercar y Alejar. Combina búsqueda, municipio, localidad y oferta. Comprueba el recuento del área y el regreso a la página 1.
2. Con más de 20 coincidencias, avanza con Siguiente o con un número, y vuelve con Anterior. Comprueba que la última página muestra las tarjetas restantes y que el mapa conserva su posición y zoom.
3. Usa Tab y Enter para abrir una tarjeta y un marcador. En un grupo cercano, pulsa Escape para cerrar el listado. A 320 px, prueba Tarjetas, Mapa, Ampliar mapa y el enlace directo `#mapa`.
4. Con Cliente y un borrador local ubicado, abre Capas privadas y alterna Mostrar mis registros. Comprueba que el marcador abre Mis meliponarios y que el total público permanece igual.

## Preparación y publicación manual

```bash
git status --short --branch
git add -- src/App.jsx src/components/ClientNavigation.jsx src/pages/Detail/DetailPage.jsx src/pages/Explore/ExplorePage.css src/pages/Explore/ExplorePage.jsx src/pages/Explore/exploreResults.mjs src/pages/Map/MapCanvas.jsx src/pages/Map/MapPage.css src/pages/Map/MapPage.jsx src/pages/Map/OwnMapLayer.css tests/exploreResults.test.mjs docs/PLAN_REDISENO.md docs/LEEME_BLOQUE_03.md
git diff --cached --check
git diff --cached --stat
git commit -m "Integra mapa y resultados paginados en Explorar"
git push origin administracion-usuarios
```

El commit guarda los cambios localmente. El push publica la rama en `origin`.
