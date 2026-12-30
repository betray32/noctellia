<p align="center"><img src="assets/noctellia.png" width="200" alt="Logo de Noctellia: una luna creciente dorada rodeada por una órbita lila, con una estrella de cuatro puntas" /></p>

<h1 align="center">Noctellia</h1>

El cielo sobre ti, en 3D. Una app de escritorio para mirar la cúpula celeste desde tu ubicación, seguir la hora dorada y aprender astronomía.

## Qué hace

**Cielo**
- 118.000 estrellas reales, 88 constelaciones, planetas, Luna y objetos de cielo profundo, en su posición exacta para tu lugar y hora.
- Zoom con la rueda desde el cielo completo hasta los anillos de Saturno. Al acercarte aparecen más estrellas.
- Mapa de todo el cielo, binoculares, rastro de estrellas y luz roja para salir a observar.
- Fichas de los astros y lecciones guiadas.
- Planificador: las próximas 30 noches según sus horas de cielo oscuro y sin Luna.

**Sol**
- Hora dorada, hora azul, salida, puesta y crepúsculos.
- El arco solar en 3D sobre una isla con luz y sombras reales, y la Tierra vista desde el espacio.
- Mapa de luz de todo el año.

**Luna**
- La Luna de cerca en cualquier fecha, con la fase, la inclinación y la cara que se ven desde tu lugar. Arrástrala para recorrer los días.
- Calendario del mes con la forma de cada noche.
- Predictor: próximas fases, próxima superluna y próximos eclipses de Luna y de Sol visibles desde tu ubicación. Haz clic en uno para verlo.

## Calidad gráfica

La app elige sola entre dos calidades según la tarjeta de video, y baja a ligera si faltan cuadros. Puedes cambiarla en **Capas > Calidad gráfica**.

- **Alta:** para tarjetas dedicadas y chips Apple Pro, Max o Ultra.
- **Ligera:** para equipos como un MacBook Air M1. Usa menos resolución 3D, guarda la Vía Láctea en una textura y dibuja a 60 cuadros en movimiento y 24 en reposo. Los textos siguen nítidos y el catálogo es el mismo.

## Widget

El botón **Widget** (tecla `W`) cambia la app por una ventana pequeña con la hora, la próxima hora dorada, el próximo evento de la Luna y el cielo de este momento. Arrástrala donde quieras: recuerda su lugar. Mientras está abierta, el motor 3D queda detenido.

## Avisos

En **Capas** puedes activar avisos de escritorio: 15 minutos antes de la hora dorada de la tarde, un día y una hora antes de un eclipse visible, y la tarde de una superluna. Vienen apagados y llegan solo mientras Noctellia o su widget estén abiertos.

## Usarla

```
npm install
npm start
```

Para desarrollar: `npm run dev`. Pruebas de los cálculos: `npm test`. Instalador para Windows: `npm run dist`. Para Mac con Apple Silicon: `npm run dist:mac`, desde un Mac.

| Tecla | Acción |
|---|---|
| Rueda, `+`, `-` | Acercar y alejar |
| Arrastrar, flechas | Mirar alrededor |
| `E` | Ver las estrellas aunque sea de día |
| `B` / `R` / `M` / `C` | Binoculares / Rastros / Mapa / Constelaciones |
| `L` | Modo Luna; ahí, las flechas cambian de día |
| `W` | Widget |
| Espacio | Pausar el tiempo |
| `Ctrl+K` | Buscar |
| `F11` | Pantalla completa |

## Identidad visual

La luna creciente, la órbita y la estrella resumen la app: mirar el cielo, seguir su movimiento y aprender. El original está en `assets/noctellia.png`; `npm run brand` genera desde ahí el logo sin fondo y los iconos.

| Color | Uso |
|---|---|
| `#0A0130` Noche | Fondo |
| `#FDD782` Luna | Acentos y acciones |
| `#967FCA` Órbita | Líneas y bordes |
| `#BBA6E9` Estrella | Detalles |

Los títulos usan Marcellus y los textos, Atkinson Hyperlegible Next.

## Ubicación y privacidad

En Windows, la app lee la ubicación del sistema. Si está desactivada, o en Mac, empieza en la ciudad principal de tu zona horaria y puedes elegir otra. Funciona sin internet: la ubicación se guarda solo en tu equipo.

## Precisión

Las posiciones se calculan con [Astronomy Engine](https://github.com/cosinekitty/astronomy). La hora dorada se define con el Sol entre −4° y 6°, y la hora azul entre −6° y −4°. Una superluna es una luna llena a menos de 360.000 km, y los eclipses penumbrales se omiten porque casi no se notan. Las horas suponen un horizonte plano: con cerros alrededor, el Sol aparece más tarde y se va antes.

La superficie de los planetas y el aspecto de las nebulosas son ilustraciones generadas en la GPU. La Luna y la Tierra usan imágenes de NASA.

## Créditos

Catálogos de [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause), ciudades de [city-timezones](https://github.com/kevinroberts/city-timezones) (MIT), texturas distribuidas con [three-globe](https://github.com/vasturiano/three-globe) y [globe.gl](https://github.com/vasturiano/globe.gl) (MIT), tipografías Marcellus y Atkinson Hyperlegible Next (OFL).
