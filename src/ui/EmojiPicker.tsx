import { useEffect, useRef, useState } from 'react';
import { useLang } from '../i18n';
import { cx } from './kit';

/** A small calm set: faces, hearts, hands, study, cosy things. */
export const EMOJI = [
  '😊', '😄', '😂', '🙂', '😉', '😍', '🥰', '😎', '🤔', '😅', '😴', '🥱', '😌', '😔', '😢', '😭', '😠', '😱', '🤗', '🤝',
  '👍', '👎', '👋', '👏', '🙏', '💪', '✌️', '🤞', '💛', '💙', '❤️', '💜', '💚', '🤍', '✨', '🔥', '🎉', '🌟', '☕', '🍪',
  '🍕', '🍎', '🐱', '🐶', '🌸', '🌈', '☀️', '🌙', '❄️', '☔', '📚', '✏️', '🎧', '🎮', '🎬', '🎵', '⚽', '🏆', '💤', '✅',
];

/** A button that opens a grid of emoji; `onPick` gets the chosen one (put it into the text field). */
export function EmojiPicker({ onPick, up = true, className }: { onPick: (emoji: string) => void; up?: boolean; className?: string }) {
  const label = useLang() === 'uk' ? 'Смайлики' : 'Emoji';
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <span className={cx('emoji-picker', className)} ref={box}>
      <button type="button" className="emoji-picker-btn" aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>
        🙂
      </button>
      {open && (
        <span className={cx('emoji-picker-grid', up && 'is-up')} role="listbox" aria-label={label}>
          {EMOJI.map((e) => (
            <button type="button" key={e} role="option" aria-selected={false} onClick={() => onPick(e)}>
              {e}
            </button>
          ))}
        </span>
      )}
    </span>
  );
}

/** Put `emoji` into a text field's value where the caret is; returns the new value. */
export function insertAt(el: HTMLInputElement | HTMLTextAreaElement | null, value: string, emoji: string): string {
  const at = el?.selectionStart ?? value.length;
  const end = el?.selectionEnd ?? at;
  return value.slice(0, at) + emoji + value.slice(end);
}
