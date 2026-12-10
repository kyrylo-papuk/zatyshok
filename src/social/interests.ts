/** Things a student can say they like. Friends see them in clubs and during visits; clubs gather around one. */
export interface Interest {
  id: string;
  emoji: string;
  /** [Ukrainian, English] */
  name: [string, string];
}

export const INTERESTS: Interest[] = [
  { id: 'art', emoji: '🎨', name: ['Малювання', 'Drawing'] },
  { id: 'music', emoji: '🎵', name: ['Музика', 'Music'] },
  { id: 'games', emoji: '🎮', name: ['Ігри', 'Games'] },
  { id: 'code', emoji: '💻', name: ['Програмування', 'Coding'] },
  { id: 'books', emoji: '📚', name: ['Книжки', 'Books'] },
  { id: 'math', emoji: '➗', name: ['Математика', 'Maths'] },
  { id: 'languages', emoji: '🗣️', name: ['Мови', 'Languages'] },
  { id: 'science', emoji: '🔬', name: ['Наука', 'Science'] },
  { id: 'history', emoji: '🏛️', name: ['Історія', 'History'] },
  { id: 'sport', emoji: '⚽', name: ['Спорт', 'Sport'] },
  { id: 'dance', emoji: '💃', name: ['Танці', 'Dance'] },
  { id: 'photo', emoji: '📷', name: ['Фото й відео', 'Photo & video'] },
  { id: 'films', emoji: '🎬', name: ['Кіно й серіали', 'Films & series'] },
  { id: 'anime', emoji: '🌸', name: ['Аніме й комікси', 'Anime & comics'] },
  { id: 'nature', emoji: '🌿', name: ['Природа', 'Nature'] },
  { id: 'animals', emoji: '🐾', name: ['Тварини', 'Animals'] },
  { id: 'cooking', emoji: '🍳', name: ['Кулінарія', 'Cooking'] },
  { id: 'crafts', emoji: '🧶', name: ['Рукоділля', 'Crafts'] },
  { id: 'writing', emoji: '✍️', name: ['Писати тексти', 'Writing'] },
  { id: 'boardgames', emoji: '🧩', name: ['Настільні ігри', 'Board games'] },
];

export const INTEREST: Record<string, Interest> = Object.fromEntries(INTERESTS.map((i) => [i.id, i]));
export const MAX_INTERESTS = 5;

/** Known interests only, no repeats, at most MAX_INTERESTS: for anything received from someone else. */
export function cleanInterests(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter((x): x is string => typeof x === 'string' && !!INTEREST[x]))].slice(0, MAX_INTERESTS);
}
