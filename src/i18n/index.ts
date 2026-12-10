import { useApp, type Lang } from '../state/store';

export type { Lang };

/** Current language; re-renders the component when it changes. */
export function useLang(): Lang {
  return useApp((s) => s.lang);
}

/**
 * Pick the current language from a `{ uk, en }` dictionary declared next to the component:
 *   const L = { uk: { title: 'Сон' }, en: { title: 'Sleep' } };
 *   const t = useTr(L);  →  t.title
 */
export function useTr<T>(dict: { uk: T; en: T }): T {
  return dict[useLang()];
}

/** For `[uk, en]` pairs, as used by the furniture catalog. */
export function pick(pair: readonly [string, string], lang: Lang): string {
  return pair[lang === 'uk' ? 0 : 1];
}

export function getLang(): Lang {
  return useApp.getState().lang;
}

const DAYS: Record<Lang, string[]> = {
  uk: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'],
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};
const DAYS_LONG: Record<Lang, string[]> = {
  uk: ['Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота', 'Неділя'],
  en: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
};
/** `day`: 0 = Monday … 6 = Sunday. */
export const dayName = (day: number, lang: Lang, long = false) => (long ? DAYS_LONG : DAYS)[lang][day];
/** Monday-based weekday index of a date. */
export const weekday = (d: Date = new Date()) => (d.getDay() + 6) % 7;
