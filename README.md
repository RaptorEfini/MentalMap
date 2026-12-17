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
