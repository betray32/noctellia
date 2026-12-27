# Noctellia

El cielo sobre ti, en 3D. Una app de escritorio para mirar la cúpula celeste desde tu ubicación, seguir la hora dorada y aprender astronomía.

## Qué hace

**Cielo**
- 118.000 estrellas reales, 88 constelaciones, planetas, Luna y objetos de cielo profundo, en su posición exacta para tu lugar y hora.
- Zoom con la rueda desde el cielo completo hasta los anillos de Saturno. Al acercarte aparecen más estrellas.
- Mapa de todo el cielo, binoculares, rastro de estrellas y luz roja para salir a observar.
- Fichas de los astros y lecciones guiadas.

**Sol**
- Hora dorada, hora azul, salida, puesta y crepúsculos.
- El arco solar en 3D sobre una isla con luz y sombras reales, y la Tierra vista desde el espacio.
- Mapa de luz de todo el año.

## Usarla

```
npm install
npm start
```

Para desarrollar: `npm run dev`. Pruebas de los cálculos: `npm test`. Instalador para Windows: `npm run dist`.

| Tecla | Acción |
|---|---|
| Rueda, `+`, `-` | Acercar y alejar |
| Arrastrar, flechas | Mirar alrededor |
| `B` / `R` / `M` / `C` | Binoculares / Rastros / Mapa / Constelaciones |
| Espacio | Pausar el tiempo |
| `Ctrl+K` | Buscar |
| `F11` | Pantalla completa |

## Ubicación y privacidad

La app lee la ubicación del servicio de Windows. Si está desactivada, empieza en la ciudad principal de tu zona horaria y puedes elegir otra. Funciona sin internet: la ubicación se guarda solo en tu equipo.

## Precisión

Las posiciones se calculan con [Astronomy Engine](https://github.com/cosinekitty/astronomy). La hora dorada se define con el Sol entre −4° y 6°, y la hora azul entre −6° y −4°. Las horas suponen un horizonte plano: con cerros alrededor, el Sol aparece más tarde y se va antes.

La superficie de los planetas y el aspecto de las nebulosas son ilustraciones generadas en la GPU. La Luna y la Tierra usan imágenes de NASA.

## Créditos

Catálogos de [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3-Clause), ciudades de [city-timezones](https://github.com/kevinroberts/city-timezones) (MIT), texturas distribuidas con [three-globe](https://github.com/vasturiano/three-globe) y [globe.gl](https://github.com/vasturiano/globe.gl) (MIT), tipografías Caprasimo y Atkinson Hyperlegible Next (OFL).
