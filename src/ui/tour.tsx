// The flyover: leave the opening screen alone for half a minute and the words fade away, the model fills the screen,
// and the camera drifts over the parts of town worth showing off, one after another, with a couple of the day's key
// events among them. Then it comes back by itself. A tap, a key, a scroll or a move of the mouse brings it back at once.
//
// The route is the city's (`flyover` in its shape). The camera is scene.ts's (`tour`). This is when it starts, what it
// visits, what is written over it, and what ends it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../core/i18n';
import type { FlyScene } from '../core/types';
import type { Shot } from './scene';

/** How long the opening screen is left alone before it starts, in seconds. */
export const IDLE = 30;
/** How long a scene is held when it doesn't say, in seconds. */
export const SHOT = 9;
/** The lights go down for this long before the first place, milliseconds. */
export const DIM = 900;

/** What is written over a scene: the part of town (or that it's on today), and the place. */
export interface Stop { shot: Shot; over: string; name: string }

/** One flyover: a reel of the city's scenes, with the day's events (already words) set among them. */
export function plan(reels: FlyScene[][], which: number, events: { over: string; name: string }[]): Stop[] {
  const reel = reels[((which % reels.length) + reels.length) % reels.length] ?? [];
  const stops: Stop[] = reel.map((s) => ({ shot: s, over: t(s.area), name: t(s.name) }));
  // After the second scene and after the fifth: never first, and never two together.
  events.slice(0, 2).forEach((e, i) => stops.splice(Math.min(stops.length, 2 + i * 4), 0, { shot: { live: i }, ...e }));
  return stops;
}

/** The words for a scene that keeps with a boat, or with an ice shanty: whichever lake the model found one on. */
export const onLake = (on: { lake: string; ice: boolean }) => ({ over: on.ice ? t('Out on the ice') : t('Out on the water'), name: on.lake });

/** A finger or a mouse that has really moved. Browsers send a move of no distance when the page changes under a still mouse. */
const moved = (e: MouseEvent, was: { x: number; y: number } | null, by: number) => was !== null && Math.hypot(e.screenX - was.x, e.screenY - was.y) > by;

/** Calls `onIdle` once nothing has been touched for `seconds`, as long as `ready` holds; then not again until something has, or `ready` has come round again. */
export function useIdle(ready: boolean, seconds: number, onIdle: () => void) {
  const latest = useRef(onIdle);
  latest.current = onIdle;
  useEffect(() => {
    if (!ready) return;
    let timer: ReturnType<typeof setTimeout>;
    let mouse: { x: number; y: number } | null = null;
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Halfway through typing something, or on another tab: wait another turn.
        const el = document.activeElement;
        if (document.hidden || el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) again();
        else latest.current();
      }, seconds * 1000);
    };
    const move = (e: MouseEvent) => {
      const first = mouse === null;
      if (!first && !moved(e, mouse, 2)) return;
      mouse = { x: e.screenX, y: e.screenY };
      if (!first) again();
    };
    const signs = ['pointerdown', 'pointerup', 'touchmove', 'wheel', 'keydown', 'scroll', 'input', 'focusin'] as const;
    for (const s of signs) addEventListener(s, again, { capture: true, passive: true });
    addEventListener('pointermove', move, { capture: true, passive: true });
    document.addEventListener('visibilitychange', again);
    again();
    return () => {
      clearTimeout(timer);
      for (const s of signs) removeEventListener(s, again, { capture: true });
      removeEventListener('pointermove', move, { capture: true });
      document.removeEventListener('visibilitychange', again);
    };
  }, [ready, seconds]);
}

/** off; the lights going down; flying; on its way back (until the model has the opening view again). */
export type Phase = 'off' | 'dim' | 'on' | 'leaving';

/**
 * What lies over the page meanwhile: the dark it fades through, the name of each place, and a sheet that takes the
 * tap that ends it, so that the same tap can't also press whatever comes back underneath. All of it is for the eyes:
 * the page itself is still there, unchanged, to anything that reads it out.
 */
export function Tour({ phase, stop, first, onEnd }: { phase: Phase; stop: Stop | undefined; first: boolean; onEnd: () => void }) {
  const end = useRef(onEnd);
  end.current = onEnd;
  // The sheet outlasts the flyover by a moment, and for as long as a finger is still down.
  const [sheet, setSheet] = useState(false);
  const pressed = useRef(false);
  const up = phase === 'dim' || phase === 'on';
  useEffect(() => {
    if (up) {
      pressed.current = false;
      return setSheet(true);
    }
    if (!sheet) return;
    const t = setInterval(() => { if (!pressed.current) setSheet(false); }, 450);
    return () => clearInterval(t);
  }, [up, sheet]);

  useEffect(() => {
    if (!sheet) return;
    let mouse: { x: number; y: number } | null = null;
    const down = () => { pressed.current = true; end.current(); };
    const lift = () => { pressed.current = false; };
    const move = (e: PointerEvent) => {
      if (mouse === null) mouse = { x: e.screenX, y: e.screenY };
      else if (moved(e, mouse, 8)) end.current();
    };
    const roll = (e: Event) => { e.preventDefault(); end.current(); };
    const key = (e: KeyboardEvent) => {
      // A shortcut is the browser's; anything else only ends the flyover.
      if (!e.metaKey && !e.ctrlKey && !e.altKey) e.preventDefault();
      end.current();
    };
    addEventListener('pointerdown', down, true);
    addEventListener('pointerup', lift, true);
    addEventListener('pointercancel', lift, true);
    addEventListener('pointermove', move, true);
    addEventListener('wheel', roll, { capture: true, passive: false });
    if (up) addEventListener('keydown', key, true);
    return () => {
      removeEventListener('pointerdown', down, true);
      removeEventListener('pointerup', lift, true);
      removeEventListener('pointercancel', lift, true);
      removeEventListener('pointermove', move, true);
      removeEventListener('wheel', roll, { capture: true });
      removeEventListener('keydown', key, true);
    };
  }, [sheet, up]);

  if (!sheet && phase === 'off') return null;
  return (
    <div class={`tour ${phase}`} aria-hidden="true">
      <div class="tour-dark" />
      {phase === 'on' && stop && (
        <p class="tour-name" key={`${stop.over}|${stop.name}`} style={{ '--hold': `${stop.shot.seconds ?? SHOT}s` }}>
          <span>{stop.over}</span>
          <strong>{stop.name}</strong>
          {first && <em>{t('Tap to come back')}</em>}
        </p>
      )}
    </div>
  );
}
