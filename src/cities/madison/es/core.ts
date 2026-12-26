// places.ts (the core list) in Spanish.

import type { PlaceWords } from '../../../core/types';

export const CORE: Record<string, PlaceWords> = {
  'picnic-point': {
    what: 'Un dedo de bosque de una milla que se mete en el lago Mendota',
    why: {
      think: 'Casi una milla de sendero lago adentro, y una banca de piedra justo en la punta.',
      nature: 'Bosque todo el camino, y al final el lago por tres lados.',
    },
    story: 'Una península angosta que te lleva casi una milla lago Mendota adentro, con el Capitolio y el campus apilados al otro lado del agua. La gente viene aquí a pensar desde hace miles de años; los túmulos funerarios junto al sendero lo dicen.',
    nudge: 'Camina hasta la punta. No te quedes en el primer círculo para fogatas. Siéntate en la banca de piedra del final y mira hacia la ciudad. Dale diez minutos antes de sacar el teléfono.',
  },
  'union-terrace': {
    what: 'Sillas de colores a la orilla del lago Mendota',
    why: {
      showoff: 'Lo más parecido que tiene Madison a una plaza del pueblo, y da a un lago.',
      lively: 'Cientos de sillas, jarras de cerveza y un lago que mirar mientras platican.',
    },
    story: 'Cientos de sillas de colores frente al lago Mendota, un puesto de brats y jarras de cerveza en lo que técnicamente es el porche trasero de una universidad. Es lo más parecido que tiene Madison a una plaza del pueblo, y es la respuesta correcta más seguido de lo que la gente de aquí admite.',
    nudge: 'Primero pide adentro una jarra o una bola de helado Babcock, y luego aparta sillas cerca del agua. Amarilla, naranja o verde: escoge una y defiéndela. Quédate hasta que el lago se ponga rosa.',
  },
  arboretum: {
    what: 'Mil doscientos acres de pradera y bosque restaurados',
    why: {
      nature: 'Mil doscientos acres, y una pradera donde no ves un edificio en ninguna dirección.',
      think: 'Silencio por acres, a unos minutos del centro.',
    },
    story: 'El lugar donde más o menos se inventó la restauración ecológica: Aldo Leopold y su equipo empezaron a replantar la pradera Curtis en los años treinta, y hoy es la pradera restaurada más antigua del mundo. Mil doscientos acres de silencio, a unos minutos del centro.',
    nudge: 'Estaciónate en el Visitor Center y camina por los jardines Longenecker hasta la pradera Curtis. Ya en la pradera, detente y da una vuelta lenta. No hay edificios en ninguna dirección.',
    moments: [
      'Las lilas de Longenecker están en su mejor momento. Las vas a oler desde el estacionamiento.',
      'Los colores de otoño en el Arboretum duran unas dos semanas. Esta es una de ellas.',
    ],
  },
  'olbrich-gardens': {
    what: 'Dieciséis acres de jardines gratis y un pabellón tailandés dorado',
    why: {
      date: 'Dieciséis acres para pasear con alguien, y un pabellón dorado que encontrar al fondo.',
    },
    story: 'Dieciséis acres de jardines cerca de la orilla este del lago Monona, gratis, y mucho mejores de lo que suelen ser las cosas gratis. Al fondo hay un pabellón tailandés dorado, un regalo de Tailandia, armado sin clavos.',
    nudge: 'Ve directo al fondo, cruza el puente sobre el arroyo Starkweather y busca el pabellón. Luego regresa despacio por el jardín de rosas. La torre vale las escaleras.',
  },
  'tenney-lock': {
    what: 'Donde el lago baja un escalón hacia el río',
    why: {
      nature: 'Puedes pararte justo encima de la esclusa y ver cómo el lago baja un escalón hacia el río.',
    },
    story: 'La esclusa baja los botes unos pies, del lago Mendota al río Yahara, y puedes pararte justo encima a mirar. Casi todos pasan junto a la esclusa y la presa sin detenerse. Tú detente.',
    nudge: 'Camina por el rompeolas hasta que se apague el ruido de la ciudad. En verano, espera a que pase un bote por la esclusa; tarda diez minutos y es extrañamente satisfactorio. No traigas nada. Mira el agua.',
  },
  'olin-park': {
    what: 'La vista del horizonte, desde el otro lado de la bahía',
    why: {
      showoff: 'La vista de postal de la cúpula sobre el agua se toma desde esta orilla.',
    },
    story: 'La vista de postal de Madison, la cúpula del Capitolio alzándose sobre el lago Monona, se toma desde aquí. El Monona Terrace de Frank Lloyd Wright está a la orilla del agua tal como él lo dibujó.',
    nudge: 'Olvídate de la vista del estacionamiento. Camina por el sendero de la orilla hacia Turville Point hasta que se abran los árboles. Ve en la última hora de luz, cuando la cúpula se pone dorada.',
  },
  'monona-terrace': {
    what: 'El jardín en la azotea de Frank Lloyd Wright, sobre el lago',
    why: {
      showoff: 'Un jardín de Frank Lloyd Wright colgado sobre el lago, y casi nadie en él.',
    },
    story: 'Wright lo diseñó en 1938 y Madison lo discutió casi sesenta años antes de construirlo. La azotea es un parque público colgado sobre el lago Monona, y casi nadie lo usa.',
    nudge: 'Baja caminando desde el Capitolio por Martin Luther King Jr. Boulevard para que el lago se abra frente a ti. Ve hasta el barandal del fondo. Quédate lo suficiente para ver pasar un tren por abajo.',
  },
  'allen-garden': {
    what: 'Un jardín amurallado escondido en medio del campus',
    why: {
      think: 'Un jardín amurallado con un estanque y una banca, escondido donde a nadie se le ocurre buscar.',
    },
    story: 'Dos acres y medio de jardines alrededor de una casa victoriana, metidos entre edificios de agricultura donde nunca lo buscarías. Los estudiantes lo usan como salón al aire libre. Los demás pasan de largo.',
    nudge: 'Busca el estanque y la banca de al lado. Siéntate. Es un jardín chico, así que no se trata de recorrerlo. Lee las etiquetas de las plantas como leerías los lomos en una librería.',
  },
  'bb-clarke': {
    what: 'Una playita al final de una calle de barrio',
    why: {
      nature: 'Un pedacito de arena, una plataforma para nadar y el lago Monona enfrente.',
    },
    story: 'Una playa chica al final de una calle residencial, con una plataforma para nadar y vista directa al otro lado del lago Monona. Es del barrio, y la comparten.',
    nudge: 'Antes de ir, revisa el estado de las playas del condado; algunos días la cierran por algas verdeazules. Nada hasta la plataforma. Después sube a Willy Street con el pelo mojado.',
  },
  'brittingham-boats': {
    what: 'Kayaks y tablas de remo en la bahía Monona',
    why: {
      move: 'Puedes estar remando diez minutos después de pensarlo, en una bahía que perdona a los principiantes.',
    },
    story: 'Una casa de botes en la bahía Monona donde puedes estar en el agua diez minutos después de pensarlo. La bahía es resguardada y poco profunda, así que perdona un primer intento en tabla de remo.',
    nudge: 'Renta un kayak, cruza la bahía y pasa bajo el puente del tren hacia el lago Monona para ver el horizonte. Date la vuelta cuando suba el viento.',
  },
  'wingra-boats': {
    what: 'Canoas en el lago tranquilo, sin motores',
    why: {
      nature: 'En este lago no hay motores, y desde una canoa en el centro la ciudad casi desaparece.',
    },
    story: 'El lago Wingra es el lago chico y poco profundo, sin lanchas de motor y con un arboreto por orilla. Desde una canoa en el centro, la ciudad casi desaparece.',
    nudge: 'Renta una canoa, no un bote de pedales. Rema hacia la orilla sur, donde entran manantiales y el agua se aclara. Mira hacia abajo.',
  },
  'owen-park': {
    what: 'Pradera y sabana de robles en una colina del lado oeste',
    why: {
      think: 'Una pradera en una colina donde, casi todas las tardes, hay más venados que personas.',
      nature: 'Pradera y sabana de robles, con la ciudad cayendo abajo.',
    },
    story: 'Una antigua finca de verano devuelta a pradera y sabana de robles, en una colina con la ciudad cayendo abajo. Está a diez minutos del centro comercial, y casi todas las tardes hay más venados que personas.',
    nudge: 'Haz primero el circuito por la pradera y luego el del bosque. Deja al perro en casa; es un parque de conservación y lo dicen en serio. Ve cerca del anochecer y camina en silencio.',
  },
  'cherokee-marsh': {
    what: 'Pasarelas por el humedal más grande del condado',
    why: {
      nature: 'Pasarelas que se meten al humedal más grande del condado, y grullas que suenan a dinosaurio.',
    },
    story: 'La cabecera de la cadena de lagos de Madison: un pantano enorme en el Yahara con pasarelas, miradores y grullas canadienses que suenan a dinosaurio. Se siente mucho más lejos de la ciudad de lo que está.',
    nudge: 'Maneja hasta el final de North Sherman Avenue. Toma la pasarela al mirador y espera ahí, en silencio, diez minutos. Algo va a aparecer.',
  },
  'pheasant-branch': {
    what: 'Manantiales que brotan hirviendo entre la arena',
    why: {
      nature: 'El agua clara empuja la arena desde abajo con tanta fuerza que parece hervir.',
    },
    story: 'Un corredor de arroyo en Middleton que lleva a unos manantiales donde el agua clara empuja la arena desde abajo con tanta fuerza que parece hervir. Corre todo el año y nunca se congela.',
    nudge: 'Camina primero al mirador de los manantiales y mira cómo se mueve la arena. Luego sube la colina de atrás para ver de lejos el Capitolio.',
  },
  jmp: {
    what: 'Un pasto largo que baja hasta el lago Mendota',
    why: {
      think: 'Un pasto que baja hasta el lago Mendota, con una sinagoga de arenisca de 1863 en una esquina.',
    },
    story: 'El patio trasero del centro: un pasto que baja hasta el lago Mendota, con voleibol, gente en la slackline y una sinagoga diminuta de arenisca de 1863 en una esquina. En una tarde cálida, medio istmo está aquí.',
    nudge: 'Trae una cobija, no una silla. Siéntate cerca del agua, lejos del voleibol. Antes de irte, acércate a leer la placa de Gates of Heaven.',
  },
  'observatory-hill': {
    what: 'Una colina sobre el lago, con túmulos efigie',
    why: {
      think: 'El punto más alto del campus: una ladera de pasto, una vista larga sobre el lago y túmulos de mil años.',
    },
    story: 'El punto más alto del campus, con un observatorio de 1870, una vista larga sobre el lago Mendota y dos túmulos efigie, un pájaro y un espíritu del agua de dos colas, que estaban aquí mil años antes que la universidad.',
    nudge: 'Siéntate en la ladera de pasto mirando al lago, justo abajo del observatorio. Después busca los túmulos; están señalados. Los atardeceres de invierno aquí arriba son cortos y valen la pena.',
  },
  'hoyt-park': {
    what: 'Fogones de piedra en el bosque',
    why: {
      nature: 'Fogones y escaleras de arenisca en el bosque, sacada de una cantera ahí mismo.',
    },
    story: 'Una colina con bosque donde cuadrillas de la Gran Depresión construyeron fogones, refugios y escaleras con arenisca sacada ahí mismo. Buena parte de la ciudad nunca ha venido.',
    nudge: 'Trae leña y algo que cocinar; los fogones de piedra son para el primero que llegue. Si no, busca el mirador y baja por el sendero de la vieja cantera.',
  },
  'elver-sledding': {
    what: 'La colina de trineo más grande de la ciudad',
    why: {
      kids: 'La colina de trineo más alta y más larga de la ciudad, y tiene luz de noche.',
      move: 'Cada bajada por la colina más grande de la ciudad se paga con la subida.',
    },
    story: 'La colina de trineo más alta y más larga de Madison, con luz de noche. Después de una buena nevada son las cien yardas más felices del condado.',
    nudge: 'Trae un trineo de verdad; el cartón no sobrevive la segunda bajada. Empieza a media colina para agarrar valor y luego sube hasta arriba. Un termo de chocolate caliente no es opcional.',
  },
  'lakeshore-path': {
    what: 'Un sendero de grava con el lago a tus pies',
    why: {
      move: 'Un sendero entre árboles con el lago a unos pies de tus zapatos todo el camino.',
    },
    story: 'Un sendero entre árboles que bordea el lago Mendota desde el Memorial Union hasta Picnic Point, con el agua a unos pies de tus zapatos todo el camino. Los estudiantes lo usan para ir a clase. Los demás se olvidan de que existe.',
    nudge: 'Empieza detrás del Union y ve hacia el oeste. Camina hasta que dejes de escribir correos en la cabeza, y entonces date la vuelta. Sin audífonos.',
  },
  'monona-loop': {
    what: 'Trece millas en bici alrededor de un lago',
    why: {
      move: 'Trece millas alrededor de un lago: el horizonte desde todos los ángulos, y una subida de verdad.',
    },
    story: 'Una ruta en bici señalizada alrededor del lago Monona, de unas trece millas, casi toda por senderos y calles tranquilas. Ves el horizonte desde todos los ángulos y hay una subida de verdad.',
    nudge: 'Ve en sentido contrario a las manecillas desde Monona Terrace para que el lago quede de tu lado del camino. ¿No tienes bici? Toma una BCycle de una estación. Párate en Olbrich Park para mirar atrás.',
  },
  'period-garden': {
    what: 'Un jardín victoriano del tamaño de una sala',
    why: {
      odd: 'Un jardín victoriano del tamaño de una sala, cuidado por los vecinos.',
    },
    story: 'Un jardín formal diminuto en una esquina de Mansion Hill, plantado y cuidado por los vecinos al estilo de las casas de 1870 que lo rodean. Desde la banqueta se te puede pasar. A casi todos se les pasa.',
    nudge: 'Entra por la reja de hierro y siéntate en la banca cinco minutos. Luego camina una cuadra en cada dirección y mira las mansiones de arenisca con las que fue hecho para combinar.',
  },
  'forest-hill': {
    what: 'Un cementerio viejo de colinas, con túmulos más viejos',
    why: {
      think: 'Silencio como solo lo tienen los cementerios, con túmulos efigie más viejos que cualquier lápida.',
    },
    story: 'El cementerio del siglo diecinueve de Madison: gobernadores, filas de soldados de la Unión, una parcela de prisioneros confederados que murieron en Camp Randall y un grupo de túmulos efigie más viejos que todos ellos. Silencio como solo lo tienen los cementerios.',
    nudge: 'Sube desde la entrada hacia las lápidas más viejas. Lee los nombres y haz la cuenta de las fechas. Busca los túmulos; uno es un ganso que perdió la cabeza por culpa del ferrocarril.',
  },
  bolz: {
    what: 'Una pirámide de vidrio llena de trópico',
    why: {
      cozy: 'Una pirámide de vidrio que en enero sigue cálida y húmeda, con pájaros sueltos volando adentro.',
    },
    story: 'Una pirámide de vidrio de cincuenta pies con palmeras, orquídeas, una cascada y pájaros que vuelan libres. Adentro hace calor y humedad en enero, y en Wisconsin eso cuenta como medicina.',
    nudge: 'Paga los pocos dólares. Da la vuelta una vez rápido y otra despacio, buscando arriba los pájaros y abajo las codornices. Quítate la chamarra antes de entrar.',
  },
  capitol: {
    what: 'Una cúpula de granito a la que simplemente entras',
    why: {
      showoff: 'Una cúpula de granito sin boleto y sin fila. Entras y miras directo hacia arriba.',
    },
    story: 'Una cúpula de granito construida unos pies más baja que la de Washington, en una colina en medio de un istmo. No hay boleto ni fila. Entras y es tuya.',
    nudge: 'Párate justo en el centro de la rotonda y mira directo hacia arriba. Luego busca fósiles en la piedra: hay una estrella de mar en una de las escaleras del pasillo norte. Si te rindes, pregúntale a un guardia.',
    moments: [
      'El mirador está abierto por el verano. Sigue subiendo después del cuarto piso.',
    ],
  },
  chazen: {
    what: 'Un museo de arte en serio que además es gratis',
    why: {
      learn: 'Una de las colecciones de arte más grandes de Wisconsin, gratis, y casi siempre casi vacía.',
    },
    story: 'Una de las colecciones de arte más grandes de Wisconsin, gratis todos los días y casi siempre casi vacía. Dos edificios unidos por un puente, con de todo, desde monedas antiguas hasta vidrio contemporáneo.',
    nudge: 'No intentes verlo todo. Sube al último piso del edificio nuevo, escoge tres cosas y quédate un rato con cada una. Las bancas están para usarse.',
  },
  mmoca: {
    what: 'Arte contemporáneo gratis en una proa de vidrio en State Street',
    why: {
      learn: 'Arte contemporáneo gratis, una escalera de vidrio y un jardín de esculturas en la azotea.',
    },
    story: 'Una esquina afilada de vidrio en State Street, con arte contemporáneo gratis adentro y un jardín de esculturas en la azotea. Solo la escalera de vidrio ya vale la entrada.',
    nudge: 'Sube la escalera de vidrio hasta arriba y empieza por la azotea; luego ve bajando. Si una obra te molesta, quédate más tiempo con esa.',
  },
  'geology-museum': {
    what: 'Dinosaurios, meteoritos y piedras que brillan',
    why: {
      kids: 'Un mastodonte, una cueva para recorrer y un cuarto de piedras que brillan, todo en cuarenta minutos.',
    },
    story: 'Un museo chico y gratis dentro de un edificio de ciencias del campus, con un esqueleto de mastodonte, una cueva para recorrer y un cuarto de luz negra con minerales fluorescentes. Toma cuarenta minutos y le gana a casi cualquier museo que tome cuatro horas.',
    nudge: 'Ve primero al cuarto de luz negra y quédate hasta que se te acostumbren los ojos. Luego busca los meteoritos, que son de lo más viejo junto a lo que vas a estar en tu vida.',
  },
  'central-library': {
    what: 'Una biblioteca del centro hecha para quedarse',
    why: {
      think: 'Una sala de lectura en el último piso tras una pared de vidrio: el mejor asiento gratis bajo techo del centro.',
    },
    story: 'Reconstruida en 2013 con una pared de vidrio, una sala de lectura en el último piso y un taller de arte llamado el Bubbler donde se hacen cosas ahí mismo. Es el mejor asiento gratis bajo techo del centro.',
    nudge: 'Sube por las escaleras al tercer piso y busca una silla junto a las ventanas. Saca un libro de un estante que nunca visitarías. Quédate un capítulo.',
  },
  'veterans-museum': {
    what: 'Un museo chico y serio en la plaza',
    why: {
      learn: 'Cuenta la guerra a través de personas de Wisconsin: sus cartas, sus abrigos, lo que cargaban.',
    },
    story: 'Un museo gratis que cuenta la guerra a través de personas de Wisconsin: sus cartas, sus abrigos, las cosas que cargaban. Escenas de tamaño real, sin glorificar.',
    nudge: 'Sáltate los paneles de la cronología si hace falta, pero lee las cartas escritas a mano en las vitrinas. Escoge a una persona y síguela de principio a fin.',
  },
  'room-of-ones-own': {
    what: 'Librería independiente, desde 1975',
    why: {
      think: 'Tarjetas del personal escritas a mano, con opinión y casi siempre acertadas. Deja que una te convenza de un libro.',
    },
    story: 'Una librería feminista que abrió en 1975 y sobrevivió a casi todas las cadenas que intentaron enterrarla. Las tarjetas de recomendación del personal están escritas a mano, tienen opinión y casi siempre aciertan.',
    nudge: 'Ignora las mesas de enfrente. Busca las recomendaciones del personal y lee las tarjetas hasta que una te convenza. Compra ese. No lo busques antes.',
  },
  'mystery-to-me': {
    what: 'Una librería de barrio en Monroe Street',
    why: {
      think: 'Una pared de novelas de misterio, en una tienda tan chica que quizá te cobre una de las dueñas.',
    },
    story: 'Empezó como tienda de misterio y creció hasta ser una librería completa sin renunciar a su pared de novelas policiacas. Es tan chica que bien puede cobrarte una de las dueñas.',
    nudge: 'Dile a quien esté en el mostrador el último libro que te encantó y pregúntale qué sigue. Luego camina por Monroe Street con la bolsa bajo el brazo.',
  },
  leopolds: {
    what: 'Una librería, un bar y un café en un solo cuarto',
    why: {
      date: 'Libros acomodados por país y un bar completo en el mismo cuarto. No se les va a acabar la plática.',
    },
    story: 'Libros acomodados por país en vez de por género, una máquina de espresso y un bar completo, todo en el mismo cuarto. Puedes tomarte un amaro mientras lees el primer capítulo de una novela del lugar donde se escribió.',
    nudge: 'Escoge un país donde nunca hayas estado y saca un libro de su estante. Pide una bebida que combine y lee diez páginas en la barra antes de decidir.',
  },
  bradburys: {
    what: 'Un café en forma de cuña junto a la plaza',
    why: {
      think: 'Un cuarto triangular diminuto con ventanas altas y espresso en serio, junto a la plaza.',
    },
    story: 'Un cuarto triangular diminuto con ventanas altas, espresso en serio y crepas hechas al momento. Hacía café con cuidado antes de que el resto de la ciudad se pusiera al día.',
    nudge: 'Pide el cortado. Siéntate en la ventana que da a la plaza. Trae algo para leer que no esté en una pantalla.',
  },
  michelangelos: {
    what: 'El café de State Street que abre hasta tarde',
    why: {
      cozy: 'Sillones que no combinan, y un cuarto de atrás donde quedarte hasta tarde con una tetera.',
    },
    story: 'Sillones que no combinan, arte local en las paredes y un cuarto de atrás donde la gente lleva décadas escribiendo tesis. Uno de los pocos lugares del centro donde puedes quedarte después de la cena sin pedir alcohol.',
    nudge: 'Pasa de largo las mesas de enfrente hasta el cuarto de atrás. Pide té en tetera, no en taza, y toma el sillón que nadie esté cuidando.',
  },
  'lakeside-coffee': {
    what: 'Un café con porche en la bahía Monona',
    why: {
      think: 'Un porche frente a la bahía Monona, y un ritmo que los lugares cerca del campus no se pueden dar.',
    },
    story: 'Un café de barrio en un viejo local, mirando la bahía Monona al otro lado de la calle. Sin prisas, como no se pueden dar el lujo de ser los lugares más cerca del campus.',
    nudge: 'Si hace calor, llévate la taza al porche y mira la bahía. Si no, toma la ventana. Pide algo horneado.',
  },
  'johnson-public-house': {
    what: 'Un café luminoso en East Johnson',
    why: {
      think: 'Grandes ventanales sobre East Johnson: con suficiente ruido para sentirse vivo y suficiente calma para trabajar.',
      lively: 'La sala del lado este cercano, con suficiente ruido para sentirse vivo.',
    },
    story: 'La sala del lado este cercano: grandes ventanales, tostadores que van rotando y un sándwich de desayuno por el que la gente cruza la ciudad. Con suficiente ruido para sentirse vivo y suficiente calma para trabajar.',
    nudge: 'Pregunta cuál es el tostador invitado y pídelo en pour-over. Toma la barra de la ventana y mira pasar East Johnson.',
  },
  'old-fashioned': {
    what: 'Comida de taberna de Wisconsin, en la plaza',
    why: {
      showoff: 'Wisconsin en una taberna: una pared larga de sus cervezas, y un brandy old fashioned hecho a la manera del estado.',
      eat: 'Cheese curds de una lechería con nombre, pedidos antes de ver el menú.',
    },
    story: 'Una taberna dedicada por completo a Wisconsin: cheese curds de una lechería con nombre, una pared larga de cervezas de Wisconsin y un brandy old fashioned hecho como el estado exige. Turística en teoría, correcta en la práctica.',
    nudge: 'Pide cheese curds y un brandy old fashioned dulce antes de siquiera ver el menú. Si hay espera, y casi siempre la hay, siéntate en la barra.',
  },
  garver: {
    what: 'Una fábrica de azúcar de 1906 llena de gente que hace comida',
    why: {
      eat: 'Recorre todo el edificio primero, y luego come en las mesas largas bajo el ladrillo viejo.',
    },
    story: 'Una fábrica de azúcar de remolacha de ladrillo, de 1906, que pasó décadas en ruinas detrás de los jardines Olbrich. Hoy tiene una pizzería, un tostador de café y un puñado de productores locales bajo techos altísimos.',
    nudge: 'Recorre todo el edificio antes de pedir nada. Luego compra una rebanada en Ian\'s y llévala a las mesas largas del atrio. Mira hacia arriba, al ladrillo viejo.',
  },
  'taqueria-guadalajara': {
    what: 'Una taquería chica y querida en South Park',
    why: {
      eat: 'Una casita que saca los tacos que Madison discute que son los mejores de la ciudad.',
    },
    story: 'Una casita en South Park Street que saca los tacos que Madison discute que son los mejores de la ciudad. Unas cuantas mesas, fila a la hora de la comida y ningún interés en que la descubran.',
    nudge: 'Pide tacos al pastor y una horchata. Pide las dos salsas. Si no hay mesa, espera; se desocupan rápido.',
  },
  tornado: {
    what: 'Un supper club de los de antes, junto a la plaza',
    why: {
      date: 'Paneles oscuros, techo bajo y charola de verduras: un lugar que parece de 1955 a propósito.',
      eat: 'Un filete de supper club, con unas papas hash browns que no debes saltarte.',
    },
    story: 'Un supper club de techo bajo y paneles oscuros que parece de 1955 a propósito. Charola de verduras en vinagre, filetes y un lounge en el sótano. El tipo de cena que Wisconsin hace mejor que nadie.',
    nudge: 'Reserva o come en la barra. Empieza con un old fashioned, pide el filete como te diga el mesero y no te saltes las hash browns.',
  },
  'madison-sourdough': {
    what: 'Una panadería café que muele su propia harina',
    why: {
      eat: 'Muelen la harina ellos mismos, y arman el desayuno y la comida sobre el pan.',
    },
    story: 'Una panadería que muele harina de grano de Wisconsin y arma todo un menú de desayuno y comida sobre el pan. La vitrina de panes dulces se vacía a primera hora de la tarde por algo.',
    nudge: 'Llega antes de las once. Pide lo que venga en el pan de masa madre de campo y llévate un croissant para después. Te lo vas a comer en el carro.',
  },
  'lazy-janes': {
    what: 'Desayuno en una casa crujiente de Willy Street',
    why: {
      eat: 'Scones calientes en una casa vieja que cruje, y gritan tu nombre por las escaleras.',
    },
    story: 'Dos pisos de una casa vieja llenos de mesas de segunda mano y olor a scones. Cuando tu comida está lista, gritan tu nombre por las escaleras.',
    nudge: 'Pide un scone, del que siga caliente, y cómetelo mientras esperas lo demás. Busca mesa arriba. Pon atención a tu nombre.',
  },
  montys: {
    what: 'Un diner de cromo en una vieja gasolinera',
    why: {
      eat: 'Meatloaf, pay y una malteada que trae el extra en el vaso de acero.',
    },
    story: 'Un diner azul y cromado construido en una antigua gasolinera, con meatloaf, malteadas y un menú vegano más largo de lo que cualquier diner necesita. Confiable como quieres que sea un diner.',
    nudge: 'Si vas solo, siéntate en la barra. Pide una malteada sea la hora que sea; el extra viene en el vaso de acero. Pay, si todavía te cabe.',
  },
  'mint-mark': {
    what: 'Platos para compartir en un cuarto diminuto del lado este',
    why: {
      date: 'Un menú corto para compartir en un cuarto angosto. Pide primero el biscuit para la mesa.',
    },
    story: 'Un restaurante de barrio angosto, con un menú corto, de temporada y pensado sobre todo para compartir. El biscuit tiene sus propios seguidores.',
    nudge: 'Pide primero el biscuit, para la mesa, antes que nada. Luego tres o cuatro platos entre dos personas. Siéntate en la barra y mira la cocina.',
  },
  babcock: {
    what: 'Helado hecho por la universidad',
    why: {
      kids: 'Helado hecho a unas yardas del mostrador, y una ventana a la planta que buscar después.',
    },
    story: 'La universidad tiene una planta lechera que funciona de verdad, y este es su mostrador. El helado se hace a unas yardas de donde te lo comes, por gente que estudia cómo hacer helado.',
    nudge: 'Pide una bola de Orange Custard Chocolate Chip; no la vas a encontrar en otro lado. Luego busca la ventana que da a la planta.',
  },
  fromagination: {
    what: 'Una quesería en la plaza',
    why: {
      showoff: 'El mejor queso de Wisconsin, vendido por gente que te dice de qué granja salió.',
    },
    story: 'Una tienda chica en la plaza del Capitolio llena del mejor queso de Wisconsin, vendido por gente que te dice de qué granja salió y cuánto tiempo tiene.',
    nudge: 'Diles qué te gusta normalmente y pide probar algo más raro. Compra una cuña chica y unas galletas y cómetelas en el pasto del Capitolio.',
  },
  rathskeller: {
    what: 'Una cervecería alemana dentro del centro estudiantil',
    why: {
      cozy: 'Una cervecería abovedada de 1928, con murales arriba y un rincón junto a la chimenea.',
    },
    story: 'Una cervecería abovedada de 1928 con murales en los arcos del techo, una chimenea y estudiantes que fingen estudiar. Es la respuesta de invierno a la Terrace de afuera.',
    nudge: 'Pide en el mostrador, luego toma una mesa bajo los murales y descifra qué andan haciendo los personajes pintados. Si el rincón junto a la chimenea está libre, ese es tu lugar.',
  },
  'weary-traveler': {
    what: 'Un bar oscuro con paneles de madera en Willy Street',
    why: {
      date: 'Madera oscura, lámparas que no combinan y un estante de juegos de mesa. Toma un gabinete.',
    },
    story: 'Madera oscura, juegos de mesa, lámparas que no combinan y una cocina que se toma la comida de bar más en serio de lo necesario. Se siente como el bar de un pueblo un poco más interesante que el tuyo.',
    nudge: 'Toma un gabinete y un juego del estante. Pide la Bob\'s Bad Breath Burger si no vas a besar a nadie después.',
  },
  mickeys: {
    what: 'Un bar de barrio con cuartos de terciopelo y un patio',
    why: {
      drink: 'Una taberna de esquina al frente, sillones de terciopelo en los cuartos de atrás, y casi nunca cobran entrada.',
    },
    story: 'Por enfrente es una taberna de esquina. Sigue caminando y se vuelve una serie de cuartos con sillones de terciopelo y cuadros raros, y luego un patio cerca del Yahara. Muchas veces hay banda. Casi nunca cobran entrada.',
    nudge: 'No te quedes en el cuarto de enfrente. Camina hasta el fondo hasta encontrar los sillones. Pide las sexy fries. Sí, así se llaman.',
  },
  'le-tigre': {
    what: 'Un bar de centro comercial que es todo tigres',
    why: {
      odd: 'Cada superficie tiene un tigre: cuadros, estatuas, peluches, terciopelo. Cuenta hasta perder la cuenta.',
    },
    story: 'No es un bar de coctelería de autor. Ni lo intenta. Cada superficie tiene un tigre: cuadros, estatuas, peluches, terciopelo. Lleva décadas en manos de una familia y la rocola está de acuerdo.',
    nudge: 'Trae efectivo. Siéntate en la barra, pide algo sencillo y cuenta tigres hasta perder la cuenta. No pidas carta de bebidas.',
  },
  'harmony-bar': {
    what: 'Un bar de barrio con escenario de verdad',
    why: {
      drink: 'Un bar de esquina como debe ser, que trae bandas de blues y roots a su cuarto de atrás.',
    },
    story: 'Un bar de esquina de Wisconsin como debe ser, que además trae buenas bandas de blues y roots a su cuarto de atrás. La hamburguesa de nuez es mejor de lo que tiene razón de ser.',
    nudge: 'Pide la hamburguesa de nuez aunque comas carne. Asómate al cuarto de atrás; si hay banda, paga la entrada sin pensarlo.',
  },
  gennas: {
    what: 'Un bar de dos pisos frente al Capitolio',
    why: {
      drink: 'La mejor vista de la cúpula del Capitolio que viene con una cerveza.',
    },
    story: 'Un bar angosto de dos pisos frente al Capitolio, donde el personal de la legislatura y los mensajeros en bici beben lado a lado. Las mesas de la banqueta tienen la mejor vista de la cúpula que viene con una cerveza.',
    nudge: 'Con buen clima, toma una mesa en la banqueta frente al Capitolio. Con malo, sube y agarra la ventana. Como sea, mira la cúpula cuando la iluminen.',
  },
  'working-draft': {
    what: 'Un taproom tranquilo y luminoso del lado este',
    why: {
      drink: 'Un taproom tranquilo y luminoso, con arte en las paredes y cervezas que prefieren lo bebible a lo extremo.',
    },
    story: 'El taproom de una cervecería que se siente más como estudio de arte que como bar deportivo: techos altos, arte local que va rotando y cervezas que prefieren lo bebible a lo extremo.',
    nudge: 'Pide una degustación e incluye la lager que tengan. Trae comida de Willy Street. Siéntate donde veas los tanques.',
  },
  'giant-jones': {
    what: 'Una cervecería orgánica diminuta de cervezas muy grandes',
    why: {
      drink: 'Dos personas que solo hacen cervezas fuertes, para tomar a sorbos. Pide porciones chicas y compártelas.',
    },
    story: 'Una cervecería orgánica certificada de dos personas que solo hace cervezas fuertes: barleywines, imperial stouts, cosas para tomar a sorbos. La sala de degustación son unas cuantas mesas junto a la sala de cocción.',
    nudge: 'Pide porciones chicas y compártelas. Pregúntale a quien esté sirviendo de qué está más orgulloso ahorita; seguro es uno de los dueños. Ve a pie o en bici. Estas cervezas no son broma.',
  },
  'natt-spil': {
    what: 'Un cuarto oscuro sin letrero y sin teléfono',
    why: {
      date: 'Discos a volumen de plática, y una luz tan baja que todos se ven bien.',
    },
    story: 'Sin letrero, sin número de teléfono, sin reservaciones. Adentro: un horno de leña, madera tallada, un DJ que pone discos a volumen de plática y una luz tan baja que todos se ven bien.',
    nudge: 'Busca la puerta sin letrero en King Street. Pide dumplings y una pizza para compartir. Trae efectivo por si acaso, y paciencia; es chico.',
  },
  gibs: {
    what: 'Cocteles con cuidado en una vieja casa de Willy Street',
    why: {
      date: 'Una sala de sillones arriba, en una casa vieja. Toma uno si está libre.',
      drink: 'Dile al bartender un destilado y un estado de ánimo, y deja que escoja.',
    },
    story: 'Una casa de dos pisos convertida en bar de cocteles, con una carta corta y seria abajo y una sala de sillones arriba. Las bebidas son precisas sin que nadie dé un discurso sobre ellas.',
    nudge: 'Sube y toma un sillón si hay uno libre. Dile al bartender un destilado y un estado de ánimo y deja que escoja. Tómate uno más de lo que pensabas, despacio.',
  },
  'robin-room': {
    what: 'Un bar de cocteles chico y con poca luz en East Johnson',
    why: {
      date: 'Una barra larga y luz de velas: de adultos sin ser acartonado.',
      drink: 'Clásicos bien hechos, y luego unos inventos de la casa que vale la pena arriesgar.',
    },
    story: 'Un cuarto de barrio angosto con una barra larga, luz de velas y una carta dividida entre clásicos bien hechos y unos cuantos inventos de la casa. De adultos sin ser acartonado.',
    nudge: 'Siéntate en la barra, no en una mesa. Empieza con un clásico para saber de qué son capaces, y luego pide lo más raro de la lista de la casa.',
  },
  merchant: {
    what: 'Coctelería de autor y cocina hasta tarde junto a la plaza',
    why: {
      drink: 'Una pared de botellas, y una carta larga de cocteles que cambia con la temporada.',
    },
    story: 'Un salón grande y elegante a una cuadra del Capitolio, con una pared de botellas y una carta larga de cocteles que cambia con la temporada. Es adonde va el centro cuando quiere arreglarse un poco.',
    nudge: 'Pregunta qué hay de nuevo en la carta de temporada y pide de ahí. Compartan un par de platos en vez de comprometerse con una cena. Después, da la vuelta a la plaza mientras la cúpula está iluminada.',
  },
  plaza: {
    what: 'La casa de la Plazaburger',
    why: {
      drink: 'Una cerveza de barril, una partida de billar y una hamburguesa con una salsa que no te van a explicar.',
    },
    story: 'Una taberna grande y sencilla con paneles de madera junto a State Street, famosa por una sola cosa: una hamburguesa delgada con una salsa secreta ácida. Los murales y las mesas de billar no han cambiado y nadie quiere que cambien.',
    nudge: 'Pide una Plazaburger y una cerveza de barril. No preguntes qué lleva la salsa; no te lo van a decir. Juega una partida de billar mientras esperas.',
  },
  'olbrich-biergarten': {
    what: 'Un biergarten a la orilla del lago, frente al horizonte',
    why: {
      drink: 'Un litro y un pretzel gigante en una mesa junto al agua, frente al horizonte.',
    },
    story: 'Mesas compartidas a la orilla del lago Monona, pretzels del tamaño de un volante y el sol bajando detrás del Capitolio al otro lado del agua. Niños y perros por todos lados, en el buen sentido.',
    nudge: 'Pide un litro y un pretzel gigante y llévalos a las mesas más cerca del agua. Llega una hora antes del atardecer y mira hacia el oeste.',
  },
  'vilas-zoo': {
    what: 'Un zoológico que siempre ha sido gratis',
    why: {
      kids: 'Un zoológico gratis, lo bastante chico para terminarlo antes de que alguien haga berrinche.',
    },
    story: 'Uno de los pocos zoológicos gratis que quedan en el país, por las condiciones de la familia que donó el terreno en 1904. Lo bastante chico para terminarlo antes de que alguien haga berrinche.',
    nudge: 'Ve directo a la ventana bajo el agua del oso polar y luego recorre al revés que la multitud. El carrusel cuesta un par de dólares; tráelos.',
  },
  'childrens-museum': {
    what: 'Un museo para tocar todo, con gallinas en la azotea',
    why: {
      kids: 'Una rueda de hámster de tamaño humano adentro, y gallinas de verdad en la azotea.',
    },
    story: 'Construido en gran parte con materiales locales rescatados, con una cabaña de troncos, una rueda de hámster de tamaño humano y gallinas de verdad en un jardín en la azotea que mira al Capitolio. Los adultos sin niños, en secreto, quisieran entrar.',
    nudge: 'Empieza en la azotea con las gallinas antes de que se llene, y luego ve bajando. Después, deja que los niños escojan el orden. Calcula más tiempo del que crees.',
  },
  'io-arcade': {
    what: 'Máquinas de arcade viejas y pinball, con bar',
    why: {
      lively: 'Unas cuantas docenas de máquinas de arcade y una fila de pinball, competitivo pero de buena onda.',
    },
    story: 'Un bar armado alrededor de unas cuantas docenas de máquinas de arcade y mesas de pinball, que mantiene funcionando gente a la que le importa. Competitivo de buena onda, un poquito nerd.',
    nudge: 'Antes de pedir una bebida, averigua cómo se pagan los juegos. Busca la fila de pinball y juega la misma máquina tres veces seguidas en vez de probarlas todas. Así se le agarra la mano.',
  },
  boulders: {
    what: 'Escalada bajo techo, sin experiencia',
    why: {
      move: 'Sin cuerdas y sin compañero: colchonetas gruesas, y paredes para quien nunca ha tocado una presa.',
    },
    story: 'Un gimnasio de escalada local de muchos años, con paredes para quien nunca ha tocado una presa y problemas para quien no hace otra cosa. La cura de un día de lluvia para cuerpos inquietos de cualquier edad.',
    nudge: 'Renta zapatos y empieza en la pared de boulder: sin cuerdas, sin compañero, colchonetas gruesas. Escala el grado más fácil hasta que se quejen tus antebrazos. Se van a quejar, y pronto.',
  },
  vitense: {
    what: 'Minigolf, adentro y afuera',
    why: {
      kids: 'Minigolf al aire libre, y un campo bajo techo más raro para cuando cambia el clima.',
    },
    story: 'Una institución del lado oeste desde los cincuenta, con minigolf al aire libre y un campo bajo techo para cuando cambia el clima. Sincero, un poco gastado, y mejor por eso.',
    nudge: 'Si hace frío, juega el campo bajo techo; de todos modos es el más raro. El que pierda paga el helado. Lleva la cuenta con honestidad o no la lleves.',
  },
  'farmers-market': {
    what: 'Toda la plaza del Capitolio, llena de granjeros',
    why: {
      showoff: 'Toda la plaza del Capitolio rodeada de granjeros: el mercado más grande de su tipo en el país.',
    },
    story: 'Cada sábado la plaza del Capitolio se llena de granjeros, y solo de granjeros: todo lo que se vende lo tiene que cultivar o hacer quien lo vende. Es el mercado más grande de su tipo en el país y no es ningún secreto.',
    nudge: 'Camina en sentido contrario a las manecillas como todos; ir contra la corriente es de novato. Compra el pan de queso picante caliente de Stella\'s y cómetelo calientito en el pasto del Capitolio. Ve antes de las nueve.',
  },
};
