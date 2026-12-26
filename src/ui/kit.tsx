import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { loadSheets, sheetsReady, spriteCanvas } from '../game/atlas';
import { CATALOG, fabricOf, spriteOf, woodOf } from '../game/catalog';
import { garlandCanvas, rugCanvas } from '../game/shell';
import type { PlacedItem } from '../game/types';
import { useLive } from '../state/store';
import { ICONS, type IconName } from './icons';

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');

/** A 24px pixel icon. Keep the size a multiple of 24 (or 12) so it stays crisp. */
export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return <span className={cx('ico', className)} style={{ width: size, height: size }} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** Colour: primary = amber (main action), success = green, error = rose (destructive), plain = cream. */
  kind?: 'primary' | 'success' | 'error' | 'plain';
  icon?: IconName;
  small?: boolean;
  block?: boolean;
};
export function Btn({ kind = 'plain', icon, small, block, className, children, disabled, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled}
      className={cx('nes-btn', kind !== 'plain' && 'is-' + kind, small && 'is-small', block && 'is-block', disabled && 'is-disabled', className)}
    >
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  );
}

/** The frame every side panel uses: title bar with a close button and a scrolling body. */
export function Panel({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <section className="panel" role="dialog" aria-label={title}>
      <header className="panel-head">
        <Icon name={icon} />
        <h2>{title}</h2>
        <button type="button" className="panel-x" aria-label="Close" onClick={() => useLive.getState().openPanel(null)}>
          <Icon name="close" />
        </button>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

/** A titled block inside a panel. */
export function Card({ title, children, tone }: { title?: string; children: ReactNode; tone?: 'warm' | 'cool' | 'alert' | 'good' }) {
  return (
    <div className={cx('card', tone && 'card-' + tone)}>
      {title && <h3>{title}</h3>}
      {children}
    </div>
  );
}

/** A row of mutually exclusive choices. */
export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: { value: NoInfer<T>; label: ReactNode }[]; onChange(v: NoInfer<T>): void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => (
        <button type="button" key={String(o.value)} role="radio" aria-checked={o.value === value} className={cx('seg-opt', o.value === value && 'on')} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** True once the sprite sheets are loaded (the component re-renders then). */
function useSheets(): boolean {
  const [ready, setReady] = useState(sheetsReady);
  useEffect(() => {
    if (ready) return;
    let live = true;
    void loadSheets().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, [ready]);
  return ready;
}

/** A piece of furniture as it looks in the room (its colours, lamps lit), fitted into a square box. */
export function ItemPic({ kind, item, box = 56 }: { kind: string; item?: Partial<PlacedItem>; box?: number }) {
  const ready = useSheets();
  const ref = useRef<HTMLCanvasElement>(null);
  const def = CATALOG[kind];
  const it: Partial<PlacedItem> = item ?? {};
  const src =
    !def || !ready
      ? null
      : def.rug
        ? rugCanvas(def.rug.w, def.rug.h, def.rug.shape, fabricOf(def, it) ?? 'lavender', def.rug.pattern)
        : def.garland
          ? garlandCanvas(def.garland.w, def.garland.colors, it.on !== false)
          : spriteCanvas(spriteOf(def, it, true), { wood: woodOf(def, it), fabric: fabricOf(def, it), off: !!def.light && it.on === false });
  const flip = !!it.flip;
  useEffect(() => {
    const c = ref.current;
    if (!c || !src) return;
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    if (flip) {
      g.translate(c.width, 0);
      g.scale(-1, 1);
    }
    g.drawImage(src, 0, 0);
    g.restore();
  }, [src, flip]);
  let k = src ? Math.min(4, box / src.width, box / src.height) : 1;
  if (k >= 1) k = Math.floor(k);
  return (
    <span className="sprite" style={{ width: box, height: box }}>
      {src && <canvas ref={ref} style={{ width: src.width * k, height: src.height * k, imageRendering: k >= 1 ? 'pixelated' : 'auto' }} />}
    </span>
  );
}

/** A character portrait: the standing-forward frame of its sprite sheet. */
export function AvatarPic({ id, size = 64 }: { id: string; size?: number }) {
  const k = size / 40;
  return (
    <span className="avatar-pic" style={{ width: size, height: size }}>
      <i style={{ backgroundImage: `url(${import.meta.env.BASE_URL}assets/chars/${id}.png)`, backgroundPosition: '-12px -396px', width: 40, height: 40, transform: `scale(${k})` }} />
    </span>
  );
}

export function Toast() {
  const toast = useLive((s) => s.toast);
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.id}>
      {toast.text}
    </div>
  );
}
