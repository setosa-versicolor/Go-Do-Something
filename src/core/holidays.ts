// The days a weekly timetable can't be trusted. A place's own page says "daily", and means "but not Christmas".

import { N } from './i18n';

export interface Holiday {
  /** In English, for `t()`. */
  name: string;
  /** Most doors are locked: nothing indoors counts as open unless the place has said so for that very day. */
  shut?: true;
}

const FIXED: Record<string, Holiday> = {
  '1-1': { name: N("New Year's Day") },
  '7-4': { name: N('the Fourth of July') },
  '12-24': { name: N('Christmas Eve') },
  '12-25': { name: N('Christmas Day'), shut: true },
  '12-31': { name: N("New Year's Eve") },
};

/** The holiday on a local date (`dow` 0 = Sunday), if it's one that changes when things are open. */
export function holidayOn({ mo, d, dow }: { mo: number; d: number; dow: number }): Holiday | undefined {
  if (mo === 11 && dow === 4 && d >= 22 && d <= 28) return { name: N('Thanksgiving'), shut: true };
  if (mo === 5 && dow === 1 && d >= 25) return { name: N('Memorial Day') };
  if (mo === 9 && dow === 1 && d <= 7) return { name: N('Labor Day') };
  return FIXED[`${mo}-${d}`];
}
