// Typed requests in Spanish: the same Intent from "tarde lluviosa, dos horas, barato" as from "rainy afternoon,
// two hours, cheap". Read alongside the English words (the tiles and the time choices are canned English), on the
// text with its accents taken off, so "música" and "musica" are one word. Whole words only, so each form is listed.

import type { Category, Mood } from './types';
import type { StartHint } from './intent';

export interface Entry {
  re: RegExp;
  moods?: Partial<Record<Mood, number>>;
  kinds?: Category[];
  flag?: 'withKids' | 'cheap' | 'inside' | 'outside' | 'surprise' | 'today' | 'snow';
}

/**
 * The text without its accents, lower case: "Mañana, café" → "manana, cafe". Each letter stays one letter, so a
 * match's place in this is its place in the text as typed, and what was heard is shown as it was written.
 */
export const plain = (text: string): string =>
  [...text].map((c) => {
    const d = c.normalize('NFD');
    return d.length > 1 && /^[a-z]$/i.test(d[0]!) ? d[0]! : c;
  }).join('');

export const LEXICON_ES: Entry[] = [
  { re: /\b(pensar|despejar(me)? la mente|despejarme|calma|tranquil[oa]|silencio|a solas|paz|reflexionar|leer|lectura|escribir|triste|estresad[oa]|agobiad[oa]|abrumad[oa]|inquiet[oa])\b/, moods: { think: 1 } },
  { re: /\b(cita|romantic[oa]|aniversario|novi[oa]|esposa|esposo|pareja|mi amor|impresionar)\b/, moods: { date: 1 } },
  { re: /\b(nin[oa]s?|hij[oa]s?|familia|chiquit[oa]s|chiquillos|peques?|bebes?|adolescentes|sobrin[oa]s?|niet[oa]s?)\b/, moods: { kids: 1 }, flag: 'withKids' },
  { re: /\b(de visita|visitas?|visitantes?|de fuera|turistas?|invitad[oa]s|mis (papas|padres|suegros)|primera vez|ensenarles|mostrarles)\b/, moods: { showoff: 1 } },
  { re: /\b(caminar|caminata|pasear|paseo|senderismo|correr|trotar|bici(cleta)?s?|pedalear|remar|kayak|canoa|nadar|ejercicio|activ[oa]s?|moverme|moverse|movernos|estirar las piernas|gastar energia|trineo|esquiar|esqui|raquetas de nieve)\b/, moods: { move: 1 } },
  { re: /\b(trineo|deslizarse en trineo|esquiar|esqui|raquetas de nieve)\b/, flag: 'snow' },
  { re: /\b(playas?|nadar|kayak|canoa|remar|en el agua)\b/, moods: { nature: 1 }, kinds: ['water'] },
  { re: /\b(hambre|comer|comida|almuerzo|almorzar|lonche|cena|cenar|desayuno|desayunar|brunch|botana|antojitos?|pizza|tacos?|hamburguesas?|sushi|ramen|fideos|tortas?|sandwich(es)?|barbacoa|bbq|tamales|pupusas|pozole|mariscos|curds)\b/, moods: { eat: 1 }, kinds: ['food', 'market'] },
  { re: /\b(tragos?|tomar algo|copas?|cervezas?|chelas?|cocteles?|cocteleria|bar(es)?|vino|cerveceria|hora feliz|sidra)\b/, moods: { drink: 1 }, kinds: ['bar'] },
  { re: /\b(cafe|cafecito|cafeteria|espresso|cafeina)\b/, moods: { cozy: 0.7, think: 0.5 }, kinds: ['cafe'] },
  { re: /\b(helados?|postres?|algo dulce|dulces?|donas?|pan dulce|pasteles?|reposteria|paletas?)\b/, moods: { eat: 0.8 }, kinds: ['treat'] },
  { re: /\b(aprender|museos?|arte|historia|ciencia|cultura|libros?|libreria|biblioteca|conferencias?|charlas?|curios[oa]|ideas|galerias?|exposicion(es)?|exhibicion(es)?)\b/, moods: { learn: 1 }, kinds: ['museum', 'bookstore', 'library', 'talk'] },
  { re: /\b(afuera|al aire libre|naturaleza|aire fresco|arboles|bosques?|lagos?|agua|parques?|sol|soleado|atardecer|puesta de sol|amanecer|pajaros|aves|estrellas|picnic|flores)\b/, moods: { nature: 1 } },
  { re: /\b(vistas?|mirador(es)?|panorama|horizonte)\b/, moods: { nature: 1 }, kinds: ['view'] },
  { re: /\b(jardin(es)?|botanico|flores)\b/, moods: { nature: 1 }, kinds: ['garden'] },
  { re: /\b(zoologico|zoo|animales)\b/, moods: { kids: 0.6, nature: 0.6 }, kinds: ['play'] },
  { re: /\b(mercados?( de granjeros)?|tianguis)\b/, moods: { eat: 0.6, lively: 0.4 }, kinds: ['market'] },
  { re: /\b(lluvia|lluvios[oa]|llueve|lloviendo|frio|helando|nieve|nevando|acogedor|calientito|refugio|gris|nublado)\b/, moods: { cozy: 1 } },
  { re: /\b(adentro|bajo techo|interior|lluvia|lluvios[oa]|llueve|lloviendo|tormentas?)\b/, flag: 'inside' },
  { re: /\b(afuera|al aire libre|aire fresco)\b/, flag: 'outside' },
  { re: /\b(amig[oa]s|grupo|gente|musica|en vivo|show|concierto|bailar|baile|ruido|divertid[oa]|diversion|fiesta|social|celebrar|cumpleanos|salir|vida nocturna|karaoke|trivia|dj)\b/, moods: { lively: 1 } },
  { re: /\b(musica|conciertos?|bandas?|jazz|shows?|espectaculos?|comedia|teatro|peliculas?|cine|escenario|microfono abierto)\b/, moods: { lively: 1 }, kinds: ['music', 'show'] },
  { re: /\b(jugar|juegos?|arcade|maquinitas|pinball|boliche|mini ?golf|escalar|escalada|billar|dardos|juegos de mesa)\b/, moods: { lively: 0.6, move: 0.5 }, kinds: ['play'] },
  { re: /\b(rar[oa]|extran[oa]|diferente|inusual|escondid[oa]|secret[oa]|nunca he ido|algo nuevo|aburrid[oa])\b/, moods: { odd: 1 } },
  { re: /\b(relajarme|relajarnos|relajar(se)?|relax|descansar|chill|estudiar|tarea|laptop|trabajar)\b/, moods: { think: 0.7, cozy: 0.6 } },
  { re: /\b(arquitectura|monumentos?|frank lloyd wright)\b/, moods: { learn: 1, showoff: 0.6 } },
  // "una tarde libre" is about time, not money: "libre" is never "free of charge" here.
  { re: /\b(barat[oa]s?|gratis|gratuit[oa]|sin dinero|sin lana|poco dinero|economic[oa]|presupuesto)\b/, flag: 'cheap' },
  { re: /\b(hoy en la ciudad|que hay|que pasa|que esta pasando|eventos?|festivales?|ferias?)\b/, flag: 'today' },
  { re: /\b(sorprendeme|sorpresa|lo que sea|cualquier cosa|tu elige|elige tu|me da igual|ni idea)\b/, flag: 'surprise' },
];

/** English words that are Spanish words too, read the English way only on an English page: "son" (they are), "solo" (only). */
export const FALSE_FRIENDS = /\b(son|solo)\b/g;

const NUMBER: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, 'un par de': 2 };

/** "dos horas", "media hora", "90 minutos", "toda la tarde". `heard` gets the words as typed. */
export function durationEs(text: string, said: (from: number, to: number) => unknown): number | undefined {
  let m = /\b(una )?media hora\b/.exec(text);
  if (m) return said(m.index, m.index + m[0].length), 30;
  m = /\b(?:unas? )?(\d+(?:[.,]\d+)?|una?|uno|dos|tres|cuatro|cinco|seis|un par de) ?(horas?|hrs?|h|minutos?|mins?)\b/.exec(text);
  if (m) {
    const n = NUMBER[m[1]!] ?? Number(m[1]!.replace(',', '.'));
    said(m.index, m.index + m[0].length);
    // "una hora y media"
    const half = /^ y media\b/.test(text.slice(m.index + m[0].length)) ? 30 : 0;
    return Math.round(m[2]!.startsWith('h') ? n * 60 + half : n);
  }
  m = /\b(todo el dia|toda la (tarde|manana|noche))\b/.exec(text);
  if (m) return said(m.index, m.index + m[0].length), m[0] === 'todo el dia' ? 360 : 240;
  m = /\b(rapido|un ratito|algo corto|poco tiempo)\b/.exec(text);
  if (m) return said(m.index, m.index + m[0].length), 45;
  return undefined;
}

const WEEKDAYS_ES = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const PART_ES: Record<string, number> = { manana: 9 * 60, mediodia: 12 * 60, tarde: 13 * 60, noche: 19 * 60 };

/**
 * When: "esta noche", "mañana", "pasado mañana", "el sábado por la mañana", "al atardecer". "Mañana" alone is
 * tomorrow; after "por la", "en la", "esta" or "de la" it is the morning ("mañana por la mañana" is both).
 */
export function startEs(text: string, said: (from: number, to: number) => unknown): StartHint | undefined {
  const hint: StartHint = {};
  const hear = (m: RegExpExecArray) => said(m.index, m.index + m[0].length);
  const sun = /\b(?:al|a la|para el|para la) (atardecer|puesta de sol|anochecer|amanecer)\b/.exec(text);
  if (sun) {
    hear(sun);
    hint.sun = sun[1] === 'amanecer' ? 'sunrise' : 'sunset';
  }
  let m = /\b(esta noche|hoy (?:en|por) la noche)\b/.exec(text);
  if (m) {
    hear(m);
    return { ...hint, dayOffset: 0, at: 18 * 60 };
  }
  m = /\bpasado manana\b/.exec(text);
  if (m) {
    hear(m);
    hint.dayOffset = 2;
  }
  // "Mañana" as a day: not the part of one ("por la mañana", "esta mañana"), and not "pasado mañana".
  for (const w of text.matchAll(/\bmanana\b/g)) {
    const before = text.slice(0, w.index);
    if (/\b(por la|en la|de la|a la|esta|toda la|pasado) $/.test(before)) continue;
    said(w.index, w.index + w[0].length);
    hint.dayOffset ??= 1;
    break;
  }
  m = new RegExp(`\\b(${WEEKDAYS_ES.join('|')})\\b`).exec(text);
  if (m) {
    hear(m);
    hint.weekday = WEEKDAYS_ES.indexOf(m[1]!);
  }
  // The part of the day. "Más tarde" is later, not the afternoon (see `anytimeEs`); "es tarde", it's late.
  for (const p of text.matchAll(/\b(?:(esta|por la|en la|de la|a la) )?(manana|mediodia|tarde|noche)\b/g)) {
    const before = text.slice(0, p.index);
    if (p[2] === 'manana' && !p[1]) continue; // tomorrow, above
    if (p[2] === 'tarde' && !p[1] && /\b(mas|muy|es|se hace|llegar|llego) $/.test(before)) continue;
    said(p.index, p.index + p[0].length);
    if (p[1] === 'esta') hint.dayOffset ??= 0;
    hint.at = PART_ES[p[2]!];
    break;
  }
  return hint.dayOffset !== undefined || hint.weekday !== undefined || hint.at !== undefined || hint.sun ? hint : undefined;
}

/** "a cualquier hora hoy", "más tarde", "el resto del día": whenever things are on that day. */
export const ANYTIME_ES = /\b(a cualquier hora( de)?( hoy)?|mas tarde|mas tardecito|en algun momento de hoy|lo que queda del dia|el resto del dia|cuando sea hoy)\b/;
