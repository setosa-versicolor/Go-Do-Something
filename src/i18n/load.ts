import { addPhrases, setLang, type Lang } from '../core/i18n';
import { setPlaceWords } from '../cities/madison';

/**
 * Everything a language needs before a page is drawn in it: its phrases, and the places in its words. English is
 * written into the code, so it needs nothing; another language is its own download, fetched only by its own pages.
 */
export async function loadLanguage(l: Lang): Promise<void> {
  if (l === 'es') {
    const [{ es }, place] = await Promise.all([import('./es'), import('../cities/madison/es')]);
    addPhrases('es', es);
    addPhrases('es', place.hoods);
    setPlaceWords(place.words);
  }
  setLang(l);
}
