// Textos educativos. Las distancias están en años luz y son valores redondeados.
import type { BodyId } from './astro.ts';

export const BODY_TEXT: Record<BodyId, { name: string; kind: string; text: string; zoom: number }> = {
  Sun: { name: 'Sol', kind: 'Estrella', zoom: 1.6, text: 'La única estrella que podemos ver como un disco. Su luz tarda unos 8 minutos en llegar. Nunca lo mires directamente, y menos con binoculares o telescopio sin filtro solar.' },
  Moon: { name: 'Luna', kind: 'Satélite de la Tierra', zoom: 1.1, text: 'Siempre nos muestra la misma cara, porque gira sobre sí misma en el mismo tiempo que tarda en rodear la Tierra. Las manchas oscuras son mares de lava antigua. El mejor momento para ver cráteres no es la luna llena: es cerca de los cuartos, cuando las sombras son largas.' },
  Mercury: { name: 'Mercurio', kind: 'Planeta rocoso', zoom: 0.012, text: 'El más rápido: da una vuelta al Sol en 88 días. Nunca se aleja mucho del Sol en el cielo, así que solo se ve un rato tras el atardecer o antes del amanecer.' },
  Venus: { name: 'Venus', kind: 'Planeta rocoso', zoom: 0.03, text: 'El punto más brillante después del Sol y la Luna. Sus nubes reflejan casi toda la luz y atrapan tanto calor que la superficie supera los 460 °C. Con telescopio muestra fases, como la Luna.' },
  Mars: { name: 'Marte', kind: 'Planeta rocoso', zoom: 0.014, text: 'Su color viene del óxido de hierro del suelo. Cada 26 meses la Tierra lo adelanta y brilla mucho más. Tiene el volcán más alto conocido, el monte Olimpo, de unos 22 km.' },
  Jupiter: { name: 'Júpiter', kind: 'Gigante gaseoso', zoom: 0.13, text: 'Pesa más que todos los demás planetas juntos. Con binoculares ya se ven sus cuatro lunas grandes, las que Galileo descubrió en 1610. Avanza el tiempo y mira cómo cambian de lugar.' },
  Saturn: { name: 'Saturno', kind: 'Gigante gaseoso', zoom: 0.022, text: 'Sus anillos son trozos de hielo y roca, desde granos de polvo hasta bloques del tamaño de una casa. Miden unos 280.000 km de ancho y, en su mayor parte, apenas decenas de metros de espesor.' },
  Uranus: { name: 'Urano', kind: 'Gigante helado', zoom: 0.004, text: 'Gira prácticamente acostado, con el eje inclinado 98 grados. Está justo en el límite de lo que se ve a simple vista, bajo un cielo muy oscuro.' },
  Neptune: { name: 'Neptuno', kind: 'Gigante helado', zoom: 0.003, text: 'Se descubrió con lápiz y papel: en 1846 lo encontraron donde los cálculos decían que debía estar. Necesitas al menos binoculares para verlo.' },
};

export const STAR_TEXT: Record<number, { ly: number; text: string }> = {
  32349: { ly: 8.6, text: 'La estrella más brillante de la noche. Lo es por cercanía más que por tamaño. La acompaña Sirio B, una enana blanca del tamaño de la Tierra con la masa del Sol.' },
  30438: { ly: 310, text: 'La segunda más brillante de la noche. Es una gigante miles de veces más luminosa que el Sol, y las sondas espaciales la usan para orientarse.' },
  71683: { ly: 4.4, text: 'El sistema estelar más cercano al Sol. Con telescopio se separa en dos estrellas parecidas a la nuestra; la tercera, Próxima Centauri, es una enana roja con al menos un planeta.' },
  69673: { ly: 37, text: 'Una gigante naranja, la más brillante del hemisferio norte celeste. Es un adelanto de lo que será el Sol cuando envejezca.' },
  91262: { ly: 25, text: 'Durante mucho tiempo fue la referencia para medir el brillo de las demás. En unos 12.000 años ocupará el lugar de estrella del norte.' },
  24608: { ly: 43, text: 'Parece una, pero son cuatro: dos gigantes amarillas muy juntas y, más lejos, un par de enanas rojas.' },
  24436: { ly: 860, text: 'Una supergigante azul, unas decenas de miles de veces más luminosa que el Sol. Compárala con Betelgeuse: el color delata la temperatura.' },
  37279: { ly: 11.5, text: 'Su nombre significa «antes del perro», porque en el norte sale poco antes que Sirio. También tiene una enana blanca de compañera.' },
  27989: { ly: 550, text: 'Una supergigante roja tan grande que, puesta en el lugar del Sol, llegaría más allá de la órbita de Marte. Explotará como supernova, quizá dentro de unos 100.000 años.' },
  7588: { ly: 139, text: 'Gira tan rápido que está achatada: su ecuador es bastante más ancho que sus polos. Marca el final del río Erídano.' },
  68702: { ly: 390, text: 'Junto con Alfa Centauri forma los «punteros»: la línea entre ambas apunta a la Cruz del Sur.' },
  97649: { ly: 17, text: 'Da una vuelta sobre sí misma en unas 9 horas. El Sol tarda cerca de 25 días.' },
  60718: { ly: 320, text: 'El pie de la Cruz del Sur. Prolonga el brazo largo de la cruz unas cuatro veces y media y llegas al polo sur celeste.' },
  62434: { ly: 280, text: 'Un brazo de la Cruz del Sur. Es una estrella azul muy caliente que pulsa varias veces al día.' },
  61084: { ly: 89, text: 'La cabeza de la Cruz del Sur y la única rojiza del grupo. Es la gigante roja de este tipo más cercana al Sol.' },
  21421: { ly: 65, text: 'El ojo del Toro. Parece formar parte de las Híades, pero está a mitad de camino: es una coincidencia de perspectiva.' },
  80763: { ly: 550, text: 'El corazón del Escorpión. Su nombre significa «rival de Marte», porque tienen un color y un brillo parecidos.' },
  65474: { ly: 250, text: 'Dos estrellas azules tan próximas que se deforman entre sí y se rodean en solo 4 días.' },
  37826: { ly: 34, text: 'Uno de los Gemelos. Es una gigante naranja, la más cercana de su tipo al Sol.' },
  36850: { ly: 51, text: 'El otro Gemelo. A simple vista es una estrella; en realidad son seis.' },
  113368: { ly: 25, text: 'Está rodeada por un gran disco de polvo, resto de la formación de su sistema. Brilla casi sola en esa zona del cielo.' },
  102098: { ly: 2600, text: 'Una de las estrellas más luminosas que ves a simple vista. Su distancia es incierta: la luz que recibes salió hace unos dos mil años o más.' },
  49669: { ly: 79, text: 'El corazón del León. Está casi sobre la eclíptica, así que la Luna pasa por delante de ella de vez en cuando.' },
  11767: { ly: 430, text: 'Marca el norte porque está casi justo sobre el eje de la Tierra. Mientras todo el cielo gira, ella apenas se mueve.' },
  14576: { ly: 90, text: 'La «estrella del demonio». Cada 2,9 días una compañera la tapa y su brillo cae a menos de la mitad durante unas horas.' },
  10826: { ly: 300, text: 'Aparece y desaparece: en unos 11 meses pasa de verse a simple vista a necesitar telescopio, y vuelve.' },
};

export const CON_TEXT: Record<string, string> = {
  Ori: 'El cazador, visible desde casi todo el mundo. Las tres estrellas alineadas del cinturón son las Tres Marías. Debajo cuelga la espada, con la Nebulosa de Orión.',
  Cru: 'La más pequeña de las 88 y la guía del sur. Su brazo largo apunta hacia el polo sur celeste. Junto a ella hay una mancha oscura, el Saco de Carbón: una nube de polvo que tapa la Vía Láctea.',
  Cen: 'El centauro rodea a la Cruz del Sur. Tiene el sistema estelar más cercano, Alfa Centauri, y el mayor cúmulo globular de la galaxia, Omega Centauri.',
  Sco: 'De las pocas que se parecen a su nombre: se distinguen las pinzas, el corazón rojizo de Antares y la cola curva. En la mitología mató a Orión, y por eso uno se pone cuando el otro sale.',
  Sgr: 'Busca una tetera: el vapor que sale del pico es la zona más densa de la Vía Láctea. Hacia allá está el centro de la galaxia, a unos 26.000 años luz.',
  Tau: 'El toro embiste a Orión. Su cara es una V de estrellas, las Híades, y en el lomo lleva las Pléyades.',
  Gem: 'Los gemelos Cástor y Pólux van de la mano. En diciembre salen de esta zona las Gemínidas, una de las mejores lluvias de meteoros.',
  Leo: 'Un signo de interrogación al revés dibuja la melena; en la base está Régulo, el corazón.',
  Vir: 'La segunda más grande. Al norte de Espiga hay un cúmulo con más de mil galaxias.',
  CMa: 'El perro de Orión. Lleva a Sirio, la estrella más brillante de la noche.',
  CMi: 'El segundo perro de Orión: apenas dos estrellas visibles, con Proción como protagonista.',
  Car: 'La quilla del barco de los argonautas, que se dividió en tres constelaciones. Tiene a Canopus y la enorme Nebulosa de Carina.',
  Vel: 'Las velas del barco Argo. Cruza una zona muy rica de la Vía Láctea.',
  Pup: 'La popa del barco Argo, llena de cúmulos de estrellas para recorrer con binoculares.',
  UMa: 'Sus siete estrellas principales forman el Carro. Las dos del borde apuntan a la Estrella Polar.',
  UMi: 'En la punta de su cola está la Estrella Polar, que señala el norte.',
  Cas: 'Una W muy fácil de reconocer. Era una reina vanidosa condenada a girar en torno al polo.',
  Cyg: 'El cisne vuela a lo largo de la Vía Láctea. También la llaman Cruz del Norte.',
  Lyr: 'La lira de Orfeo, pequeña y marcada por Vega. Contiene la Nebulosa del Anillo.',
  Aql: 'El águila que llevaba los rayos de Zeus. Altair, su estrella principal, forma con Vega y Deneb un gran triángulo.',
  Peg: 'El caballo alado. Busca un cuadrado grande y casi vacío: es su cuerpo.',
  And: 'La princesa encadenada. Contiene la galaxia de Andrómeda, lo más lejano que se ve a simple vista con facilidad: 2,5 millones de años luz.',
  Per: 'El héroe que rescató a Andrómeda. En la mano sostiene la cabeza de Medusa, marcada por Algol, la estrella que parpadea.',
  Aur: 'El cochero lleva una cabra en brazos: Capella, que significa «cabrita».',
  Boo: 'Tiene forma de volantín. En la punta de abajo brilla Arturo.',
  PsA: 'Una sola estrella llama la atención: Fomalhaut, «la boca del pez».',
  Eri: 'Un río larguísimo que nace junto a Orión y termina en Achernar, muy al sur.',
  Tuc: 'Guarda la Pequeña Nube de Magallanes y 47 Tucanae, un cúmulo globular visible a simple vista.',
  Dor: 'El pez dorado alberga la mayor parte de la Gran Nube de Magallanes, una galaxia vecina.',
  Oct: 'Contiene el polo sur celeste. No hay una estrella brillante que lo marque, por eso se usa la Cruz del Sur.',
  Aqr: 'El que vierte el agua. En ella se encuentra la Nebulosa de la Hélice.',
  Psc: 'Dos peces atados por un cordel. Aquí está el Sol cuando comienza el otoño del hemisferio sur.',
  Ari: 'El carnero del vellocino de oro. Hace dos mil años el Sol estaba aquí en el equinoccio de marzo.',
  Cnc: 'Tenue, pero con un premio: el cúmulo del Pesebre, una mancha visible a simple vista en cielos oscuros.',
  Lib: 'La única del zodiaco que representa un objeto. Antes sus estrellas eran las pinzas del Escorpión.',
  Cap: 'Mitad cabra, mitad pez. Forma un triángulo tenue y es una de las constelaciones más antiguas.',
  Vul: 'El zorro del cielo, y la favorita de Noctellia. Es tenue, pero aquí se descubrió el primer púlsar en 1967.',
  TrA: 'Tres estrellas que forman un triángulo casi equilátero, fácil de encontrar cerca de Alfa Centauri.',
  Her: 'El héroe arrodillado. En su costado está el Gran Cúmulo, con cientos de miles de estrellas.',
};

export const DEEP_TEXT: Record<string, { ly?: number; text: string }> = {
  M42: { ly: 1340, text: 'Una fábrica de estrellas que se ve a simple vista en la espada de Orión. Dentro se forman cientos de soles nuevos, algunos con discos que darán planetas.' },
  M45: { ly: 440, text: 'Un cúmulo joven, de unos 100 millones de años. A simple vista se cuentan seis o siete estrellas; con binoculares, decenas.' },
  M31: { ly: 2500000, text: 'La galaxia grande más cercana, con alrededor de un billón de estrellas. En el cielo mide unas seis veces el ancho de la Luna, aunque a simple vista solo se nota el centro.' },
  M8: { ly: 4100, text: 'Una nube de gas donde nacen estrellas, visible a simple vista en cielos oscuros cerca del centro galáctico.' },
  M7: { ly: 980, text: 'Un cúmulo brillante junto a la cola del Escorpión. Ptolomeo lo anotó en el año 130.' },
  M13: { ly: 22200, text: 'Cientos de miles de estrellas en una esfera. En 1974 se le envió un mensaje de radio desde Arecibo.' },
  M57: { ly: 2300, text: 'El último suspiro de una estrella parecida al Sol: expulsó sus capas y dejó una enana blanca en el centro.' },
  M1: { ly: 6500, text: 'Restos de una supernova que astrónomos chinos vieron de día en el año 1054. En el centro gira un púlsar 30 veces por segundo.' },
  M44: { ly: 610, text: 'Un enjambre de unas mil estrellas. Galileo fue el primero en separarlas con un telescopio.' },
  M104: { ly: 30000000, text: 'Una galaxia casi de perfil con una franja de polvo que le da forma de sombrero.' },
  M83: { ly: 15000000, text: 'Una espiral vista de frente, con brazos llenos de estrellas nuevas.' },
  'NGC 3372': { ly: 8500, text: 'Cuatro veces más grande que la Nebulosa de Orión. Contiene a Eta Carinae, una estrella inestable que en 1843 llegó a ser la segunda más brillante del cielo.' },
  'NGC 5139': { ly: 17000, text: 'El mayor cúmulo globular de la Vía Láctea, con unos 10 millones de estrellas. Quizá sea el núcleo de una galaxia que la nuestra absorbió.' },
  'NGC 104': { ly: 14500, text: 'El segundo cúmulo globular más brillante. Se ve como una estrella borrosa junto a la Pequeña Nube de Magallanes.' },
  'PGC 17223': { ly: 160000, text: 'Una galaxia satélite de la nuestra que parece un trozo suelto de Vía Láctea. En 1987 explotó en ella la supernova más cercana en casi 400 años.' },
  'NGC 292': { ly: 200000, text: 'La compañera menor. Midiendo sus estrellas variables, Henrietta Leavitt encontró en 1912 la clave para calcular distancias en el universo.' },
  'IC 2602': { ly: 480, text: 'La versión austral de las Pléyades, fácil de ver a simple vista cerca de la Cruz del Sur.' },
  'C 41': { ly: 153, text: 'El cúmulo abierto más cercano al Sol. Forma la cara del Toro.' },
};
export const DEEP_KIND = { open: 'Cúmulo abierto', globular: 'Cúmulo globular', nebula: 'Nebulosa', planetary: 'Restos de una estrella', galaxy: 'Galaxia', cloud: 'Galaxia satélite' } as const;
export const DEEP_GENERIC = {
  open: 'Un grupo de estrellas que nacieron juntas de la misma nube y todavía viajan en grupo.',
  globular: 'Una esfera de estrellas muy antiguas que orbita la Vía Láctea, algunas con más de 10.000 millones de años.',
  nebula: 'Una nube de gas y polvo. El tono rojizo es hidrógeno encendido por estrellas jóvenes.',
  planetary: 'El gas que expulsó una estrella al final de su vida.',
  galaxy: 'Una ciudad de miles de millones de estrellas, muy lejos de la nuestra.',
  cloud: 'Una galaxia pequeña que acompaña a la nuestra.',
} as const;

/** Color y temperatura aproximada a partir del índice B-V (fórmula de Ballesteros). */
export function starNature(bv: number) {
  const t = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const color = bv < 0 ? 'azul' : bv < 0.3 ? 'blanco azulado' : bv < 0.58 ? 'blanco' : bv < 0.85 ? 'amarillo' : bv < 1.4 ? 'naranja' : 'rojizo';
  return { kelvin: Math.round(t / 100) * 100, color };
}

export interface Scene {
  target?: string; altAz?: [number, number]; fov?: number; hour?: number; rate?: number; mode?: 'sky' | 'sun'; sunView?: 'dome' | 'earth'; bortle?: number; trails?: boolean;
  layers?: Partial<import('./state.ts').Layers>; highlight?: string;
}
export interface Lesson { title: string; minutes: number; steps: { text: string; scene: Scene }[] }

/** Las lecciones dependen del hemisferio: el polo visible cambia. */
export function lessons(lat: number): Lesson[] {
  const south = lat < 0, pole = Math.max(12, Math.abs(lat)), poleAz = south ? 180 : 0;
  return [
    { title: south ? 'Encuentra el sur con las estrellas' : 'Encuentra el norte con las estrellas', minutes: 2, steps: south ? [
      { text: 'Esta es la Cruz del Sur. Ha guiado a navegantes durante siglos.', scene: { mode: 'sky', target: 'con:Cru', fov: 34, hour: 23, highlight: 'con:Cru' } },
      { text: 'Las dos estrellas brillantes a su lado son los punteros. Te confirman que miras la cruz correcta y no la Falsa Cruz.', scene: { target: 'star:68702', fov: 40, highlight: 'con:Cen' } },
      { text: 'Alarga el brazo mayor de la cruz unas cuatro veces y media. Ahí está el polo sur celeste. Baja en línea recta al horizonte: ese es el sur.', scene: { altAz: [pole * 0.6, 158], fov: 100, highlight: 'con:Cru', layers: { equator: true } } },
    ] : [
      { text: 'La Osa Mayor tiene siete estrellas que forman un carro.', scene: { mode: 'sky', target: 'con:UMa', fov: 50, hour: 23, highlight: 'con:UMa' } },
      { text: 'Las dos del borde del carro apuntan a la Estrella Polar.', scene: { target: 'star:11767', fov: 60, highlight: 'con:UMi' } },
      { text: 'La Polar está casi sobre el eje de la Tierra. Baja en línea recta al horizonte: ese es el norte.', scene: { altAz: [pole, 0], fov: 90, layers: { equator: true } } },
    ] },
    { title: '¿Por qué giran las estrellas?', minutes: 2, steps: [
      { text: 'Mira hacia el polo celeste. Voy a dejar abierta la cámara mientras pasa la noche.', scene: { mode: 'sky', altAz: [Math.min(pole, 50), poleAz], fov: 100, hour: 22, rate: 1, layers: { figures: false } } },
      { text: 'Cada estrella dibuja un arco alrededor del mismo punto. No se mueven ellas: gira la Tierra, 15 grados por hora.', scene: { trails: true, rate: 1200, layers: { figures: false, names: false } } },
      { text: 'La altura del polo sobre el horizonte es igual a tu latitud. Si viajas, el centro del giro sube o baja.', scene: { trails: true, rate: 1200 } },
    ] },
    { title: 'El camino de los planetas', minutes: 2, steps: [
      { text: 'La línea dorada es la eclíptica: el camino del Sol entre las estrellas a lo largo del año.', scene: { mode: 'sky', altAz: [90, poleAz], fov: 216, hour: 22, layers: { ecliptic: true, names: true } } },
      { text: 'La Luna y los planetas siempre están cerca de ella, porque todos orbitamos casi en el mismo plano.', scene: { target: 'body:Jupiter', fov: 60, layers: { ecliptic: true } } },
      { text: 'Las constelaciones que cruza son las del zodiaco. Cruza también una más: Ofiuco.', scene: { target: 'con:Oph', fov: 70, highlight: 'con:Oph', layers: { ecliptic: true, ground: false } } },
    ] },
    { title: 'El color es temperatura', minutes: 1, steps: [
      { text: 'Betelgeuse es rojiza. Es fría para ser estrella: unos 3.500 °C.', scene: { mode: 'sky', target: 'star:27989', fov: 16, hour: 23, layers: { ground: false } } },
      { text: 'Rigel, en la misma constelación, es azulada y supera los 11.000 °C. En las estrellas, azul es más caliente que rojo.', scene: { target: 'star:24436', fov: 16, layers: { ground: false } } },
    ] },
    { title: 'Las estrellas que nos roba la ciudad', minutes: 1, steps: [
      { text: 'Este es el cielo de un lugar muy oscuro, lejos de las ciudades.', scene: { mode: 'sky', altAz: [42, poleAz], fov: 95, hour: 23, bortle: 1 } },
      { text: 'Este es el mismo cielo desde el centro de una ciudad grande. Las estrellas siguen ahí: la luz artificial las esconde.', scene: { altAz: [42, poleAz], fov: 95, bortle: 9 } },
    ] },
    { title: 'Qué es la hora dorada', minutes: 1, steps: [
      { text: 'Con el Sol bajo, su luz atraviesa mucho más aire. El azul se dispersa en el camino y llega lo cálido.', scene: { mode: 'sun', sunView: 'dome', hour: -1 } },
      { text: 'Desde el espacio se ve como una franja que recorre el planeta. Siempre es la hora dorada en algún lugar.', scene: { mode: 'sun', sunView: 'earth', hour: -1 } },
    ] },
  ];
}
