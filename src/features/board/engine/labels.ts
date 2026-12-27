/** Names, health bars, conditions and flying numbers that follow figures on the screen. Plain page elements, so text stays sharp. */

import { Vector3, type PerspectiveCamera } from 'three';
import { lessMotion } from '@/core/comfort';

export interface LabelInfo {
  name?: string;
  /** Shown after the name, such as a number for one of many. */
  note?: string;
  /** 0 to 1, or null when it isn't known. */
  bar?: number | null;
  /** For example "12 / 30" or "bloodied". */
  health?: string;
  marks?: { id: string; name: string; color?: string }[];
  /** 'gm' shows that players can't see this one. */
  hidden?: boolean;
  strong?: boolean;
  lift?: number;
}

const tone = (left: number) => (left > 0.6 ? 'var(--ui-good)' : left > 0.3 ? 'var(--ui-warn)' : 'var(--ui-bad)');

const CHIP = 'paper rounded-full bg-panel px-1.5 text-sm leading-5 text-ink shadow-sm';

interface Label {
  element: HTMLDivElement;
  signature: string;
  at: Vector3;
  shown: boolean;
}

export type FloatTone = 'harm' | 'heal' | 'miss' | 'crit' | 'note';

const FLOAT: Record<FloatTone, string> = {
  harm: 'text-bad',
  heal: 'text-good',
  miss: 'text-ink',
  crit: 'text-accent-text',
  note: 'text-ink',
};

export class Labels {
  readonly element = document.createElement('div');
  private readonly labels = new Map<string, Label>();
  private readonly floats = new Set<{ element: HTMLElement; at: Vector3 }>();
  private width = 1;
  private height = 1;

  constructor() {
    this.element.className = 'cloth pointer-events-none absolute inset-0 overflow-hidden';
    this.element.setAttribute('aria-hidden', 'true');
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  set(id: string, info: LabelInfo | null) {
    let label = this.labels.get(id);
    if (!info) {
      label?.element.remove();
      this.labels.delete(id);
      return;
    }
    if (!label) {
      const element = document.createElement('div');
      element.className = 'absolute left-0 top-0 flex w-max flex-col items-center gap-1 will-change-transform';
      this.element.append(element);
      label = { element, signature: '', at: new Vector3(), shown: true };
      this.labels.set(id, label);
    }
    const signature = JSON.stringify(info);
    if (signature === label.signature) return;
    label.signature = signature;
    const parts: HTMLElement[] = [];
    if (info.marks?.length) {
      const row = make('div', 'flex max-w-40 flex-wrap justify-center gap-0.5');
      for (const mark of info.marks.slice(0, 5)) {
        const chip = make('span', CHIP, mark.name);
        if (mark.color) chip.style.boxShadow = `inset 0 0 0 1.5px ${mark.color}`;
        row.append(chip);
      }
      if (info.marks.length > 5) row.append(make('span', CHIP, `+${info.marks.length - 5}`));
      parts.push(row);
    }
    if (info.name) {
      const row = make(
        'div',
        `flex items-baseline gap-1.5 rounded-control px-2 py-0.5 text-sm leading-tight shadow-sm ${info.strong ? 'paper bg-panel font-semibold text-ink' : 'bg-sunken/85 text-ink'}`,
      );
      row.append(make('span', '', info.name));
      if (info.note) row.append(make('span', 'opacity-70', info.note));
      if (info.health) row.append(make('span', 'nums opacity-80', info.health));
      if (info.lift) row.append(make('span', 'nums opacity-80', `${info.lift} ft up`));
      if (info.hidden) row.append(make('span', 'opacity-80', 'hidden'));
      parts.push(row);
    }
    if (info.bar !== undefined && info.bar !== null) {
      const track = make('div', 'h-1.5 w-14 overflow-hidden rounded-full bg-sunken/90 p-px');
      const fill = make('div', 'h-full rounded-full transition-[width] duration-500');
      fill.style.width = `${Math.max(0, Math.min(1, info.bar)) * 100}%`;
      fill.style.background = tone(info.bar);
      track.append(fill);
      parts.push(track);
    }
    label.element.replaceChildren(...parts);
  }

  has(id: string) {
    return this.labels.has(id);
  }

  place(id: string, x: number, y: number, z: number, shown: boolean) {
    const label = this.labels.get(id);
    if (!label) return;
    label.at.set(x, y, z);
    if (label.shown !== shown) {
      label.shown = shown;
      label.element.style.display = shown ? '' : 'none';
    }
  }

  /** Text that rises and fades, such as the damage of a blow. */
  float(text: string, kind: FloatTone, x: number, y: number, z: number) {
    const holder = make('div', 'absolute left-0 top-0');
    const words = make(
      'div',
      `nums -translate-x-1/2 whitespace-nowrap font-bold ${kind === 'crit' ? 'text-4xl' : kind === 'harm' || kind === 'heal' ? 'text-3xl' : 'text-lg'} ${FLOAT[kind]}`,
      text,
    );
    words.style.textShadow = '0 2px 3px #000c, 0 0 14px #000a';
    holder.append(words);
    this.element.append(holder);
    const entry = { element: holder, at: new Vector3(x, y, z) };
    this.floats.add(entry);
    const still = lessMotion();
    const side = (this.floats.size % 3) - 1;
    const motion = words.animate(
      still
        ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }]
        : [
            { opacity: 0, transform: 'translate(-50%, 10px) scale(0.6)' },
            { opacity: 1, transform: `translate(calc(-50% + ${side * 10}px), -18px) scale(1.12)`, offset: 0.14 },
            { opacity: 1, transform: `translate(calc(-50% + ${side * 16}px), -34px) scale(1)`, offset: 0.65 },
            { opacity: 0, transform: `translate(calc(-50% + ${side * 20}px), -66px) scale(0.96)` },
          ],
      { duration: kind === 'crit' ? 1900 : 1500, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
    );
    const done = () => {
      holder.remove();
      this.floats.delete(entry);
    };
    motion.onfinish = done;
    motion.oncancel = done;
  }

  update(camera: PerspectiveCamera) {
    for (const { element, at, shown } of this.labels.values()) if (shown) this.move(element, at, camera, '-100%');
    for (const { element, at } of this.floats) this.move(element, at, camera, '-100%');
  }

  private move(element: HTMLElement, at: Vector3, camera: PerspectiveCamera, up: string) {
    point.copy(at).project(camera);
    if (point.z > 1) {
      element.style.visibility = 'hidden';
      return;
    }
    element.style.visibility = '';
    const x = (point.x * 0.5 + 0.5) * this.width;
    const y = (0.5 - point.y * 0.5) * this.height;
    element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, ${up})`;
  }

  dispose() {
    this.element.remove();
    this.labels.clear();
    this.floats.clear();
  }
}

const point = new Vector3();

function make(tag: string, className: string, text?: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
