# MentalMap

PWA en español para construir mapas mentales de forma visual. Sin dependencias de ejecución, backend ni CDN.

## Funciones

- Lienzo con nodos arrastrables, ramas, desplazamiento, zoom y ajuste automático.
- Título, notas y colores por idea. Añadir ramas, plegar o eliminar subárboles.
- Deshacer/rehacer y guardado local automático.
- Importación y exportación JSON (formato versionado).
- Manifest e iconos instalables, service worker y funcionamiento offline tras la primera visita.

Los mapas se almacenan en el navegador del dispositivo, no en GitHub. Exporta copias de seguridad antes de eliminar datos del navegador. Esta versión trabaja con un mapa activo; para gestionar varios, exporta/importa sus archivos. No incluye sincronización entre dispositivos.

## Desarrollo

Con Node.js 20+ y Python 3:

```sh
npm test
npm start
```

Abre http://localhost:8000. No hay compilación ni instalación de dependencias.

## GitHub Pages

En Settings → Pages selecciona **Deploy from a branch**, rama **main**, carpeta **/ (root)** y guarda. La URL prevista es https://raptorefini.github.io/MentalMap/. Todos los recursos usan rutas relativas para soportar el subdirectorio de GitHub Pages.

Para actualizar los recursos offline, incrementa la versión de la clave de caché y verifica los archivos del service worker.

## Estructura

- `index.html`: interfaz y controles.
- `src/app.js`: manejo del editor y persistencia.
- `src/model.js`: modelo, operaciones de árbol y validación.
- `src/styles.css`: diseño adaptable.
- `manifest.webmanifest`, `sw.js`, `icons/`: PWA.
- `tests/`: pruebas del modelo.

## Acciones contextuales

Toca o haz clic en una idea para mostrar sus controles alrededor del nodo: editar, cambiar color, crear una rama o una idea hermana, plegar/desplegar y eliminar (según corresponda). No giran ni cambian de tamaño con el zoom. Al arrastrar se ocultan temporalmente; un toque en el fondo los cierra. El panel de propiedades sigue disponible para editar detalles.

En orientación vertical el panel de propiedades se acopla abajo (en tablet usa dos columnas); en horizontal permanece al lado derecho. El lienzo conserva su zoom y centro al cambiar de tamaño.

## Cámara rotatoria

Gira el lienzo con dos dedos mientras haces zoom y lo desplazas. Los textos, las ideas, los conectores y la retícula giran juntos; la interfaz y las acciones orbitantes permanecen derechas. En escritorio, usa Mayús + rueda o Q/E con el lienzo enfocado. El indicador de grados restablece la rotación a 0°. Ajustar mapa conserva el ángulo actual. Girar la cámara no modifica el JSON de las ideas existentes. Cada idea conserva su propia orientación.

## Interfaz de celular

En pantallas compactas, el encabezado deja el nombre del mapa y un menú (…) con Nuevo, Importar, Exportar e Instalar (cuando está disponible). La barra de navegación queda al pie del lienzo: deshacer, rehacer, ajustar, propiedades, rotación y zoom. Toca el porcentaje para mostrar los botones de zoom. Los gestos de dos dedos siguen activos.

En vertical, el panel de propiedades empieza cerrado. Toca o desliza hacia arriba su asa para ampliarlo; vuelve a tocarla o deslízala hacia abajo para contraerlo. Un deslizamiento hacia abajo desde el panel compacto lo cierra. El contenido del panel se puede desplazar. Al enfocar un campo en un dispositivo táctil, se activa un modo escritura separado del lienzo.

## Ideas independientes

Mantén presionado durante aproximadamente medio segundo un punto vacío del lienzo (también funciona con el ratón). Cuando aparezca el indicador, suelta para crear una idea independiente, sin conexión a la central. Se selecciona en la posición exacta de la pulsación, incluso con zoom o rotación, sin ajustar la cámara ni abrir las propiedades. Arrastrar, usar un segundo dedo o cancelar la pulsación no crea una idea.

Las ideas independientes tienen `parent: null` en el JSON y pueden tener sus propias ramas. La idea central conserva su identificador `root` y su protección contra eliminación. Los archivos anteriores siguen siendo válidos; los que incluyan ideas independientes necesitan esta versión o una posterior.

## Orientación de cada idea

Las ideas nuevas nacen derechas respecto a la pantalla en el ángulo actual de la cámara. Por ejemplo, gira la cámara a 89° y crea una idea: al restablecer la cámara a 0°, la idea conserva su inclinación de -89° en el mapa. Lo mismo aplica a las ramas e ideas hermanas nuevas. Girar la cámara después no cambia la orientación almacenada.

La propiedad `angle` (radianes, respecto al mapa) es opcional en archivos anteriores y se interpreta como 0 si falta. El ajuste de mapa incluye las esquinas de las ideas rotadas, y los conectores se anclan a sus lados locales.


## Modo escritura y viewport visual

En celular y tablet, al editar el título o las notas se abre un editor flotante sobre el área visible, usando los mismos campos de la interfaz normal. También funciona al renombrar el mapa. Los controles del lienzo se ocultan mientras escribes. Toca **Listo** (o el lienzo) para terminar; el panel recupera su estado previo, sin ajustar el zoom, la rotación ni el desplazamiento de la cámara.

`src/viewport.js` es el controlador reutilizable: publica el rectángulo de `window.visualViewport` (incluyendo sus offsets) como variables CSS `--visual-*`, con fallback al viewport de ventana. Agrupa eventos de resize/scroll en requestAnimationFrame. El modo escritura congela la geometría del lienzo mientras se abre o cierra el teclado; no depende de una altura de teclado fija. La activación por foco táctil también funciona con teclado físico; un teclado flotante que no reduzca el viewport puede seguir cubriendo contenido porque el navegador no informa su geometría.
