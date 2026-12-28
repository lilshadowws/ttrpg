import { type CSSProperties, type ReactNode, useContext, useLayoutEffect, useRef } from 'react';
import type { Character } from '@/core/types/character';
import type { DerivedSheet, Feature, RollSpec, RuleOption, Ruleset, Vital } from '@/rules/types';
import { cx, Markdown, Popover } from '@/ui';
import { sourceLine, sourceOf } from '../Source';
import type { Paper } from '../print/content';
import { isOpen, SheetContext, vitalNow } from '../sheet/state';
import { shownValue } from '../model';

/**
 * The building stones of the official-style sheets: boxes with small labels, circles to mark, lines to write on.
 * On screen they can be clicked: numbers roll, circles are marked. On paper they are plain ink.
 */
export interface Desk extends Paper {
  /** On screen, to play with. Otherwise it goes to the printer. */
  live: boolean;
  portrait?: string;
  body?: string;
}

export const statOf = (sheet: DerivedSheet, id: string) => sheet.stats.find((one) => one.id === id);
export const vitalOf = (sheet: DerivedSheet, id: string) => sheet.vitals.find((one) => one.id === id && one.max > 0);

export function answer(character: Character, ...ids: string[]): string {
  return ids
    .map((id) => character.choices[id])
    .filter((one): one is string => typeof one === 'string' && one.trim() !== '')
    .join('\n');
}
/** The names behind a choice: class, people, background. */
export function chosen(ruleset: Ruleset, character: Character, ...ids: string[]): string {
  const names: string[] = [];
  for (const id of ids) {
    const value = character.choices[id];
    for (const one of Array.isArray(value) ? value : [value]) {
      if (typeof one !== 'string' || !one) continue;
      for (const list of Object.values(ruleset.collections)) {
        const found = list.find((option) => option.id === one);
        if (found) {
          names.push(found.name);
          break;
        }
      }
    }
  }
  return [...new Set(names)].join(', ');
}

const useTools = (live: boolean) => {
  const tools = useContext(SheetContext);
  return live && tools?.editable ? tools : null;
};

/** Makes small print smaller until it fits its box. What still doesn't fit is told, never cut off silently. */
export function Fit({ children, max = 8.4, min = 5.4, style, watch, lines }: { children: ReactNode; /** Lines to write on under what is there. */ lines?: boolean; max?: number; min?: number; style?: CSSProperties; watch: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      if (!el || !el.clientHeight) return;
      let size = max;
      el.style.fontSize = `${size}pt`;
      while (size > min && el.scrollHeight > el.clientHeight + 1) {
        size -= 0.2;
        el.style.fontSize = `${size}pt`;
      }
      if (more.current) more.current.hidden = el.scrollHeight <= el.clientHeight + 1;
    };
    fit();
    void document.fonts?.ready.then(fit);
  }, [max, min, watch]);
  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', ...style }}>
      <div ref={box} style={{ flex: 1, minHeight: 0, overflow: 'hidden', lineHeight: 1.28, display: 'flex', flexDirection: 'column' }}>
        {children}
        {lines && <div className="o-lines" style={{ minHeight: 0, margin: '0.6mm 0 1mm' }} />}
      </div>
      <p ref={more} hidden style={{ fontSize: '6.4pt', fontWeight: 600, background: 'var(--ui-panel)', color: 'var(--ui-accent-text)' }}>
        There is more. See the pages with all your abilities.
      </p>
    </div>
  );
}

/** A framed box. Official sheets put the label under the number or on top of a list. */
export function Box({ label, children, style, foot, strong, className }: { label?: ReactNode; children?: ReactNode; style?: CSSProperties; foot?: boolean; strong?: boolean; className?: string }) {
  const name = label && <p className={cx('o-label', foot && 'o-foot')}>{label}</p>;
  return (
    <section className={cx('o-box', foot && 'o-footed', strong && 'o-strong', className)} style={style}>
      {!foot && name}
      {children}
      {foot && name}
    </section>
  );
}

/** Words on a line, with a small label under it. */
export function Line({ label, value, style, big }: { label: string; value?: string; style?: CSSProperties; big?: boolean }) {
  return (
    <div style={{ minWidth: 0, ...style }}>
      <p style={{ borderBottom: '0.25mm solid var(--ui-line-strong)', fontSize: big ? '19pt' : (value?.length ?? 0) > 26 ? '7.4pt' : '9.4pt', fontWeight: 600, lineHeight: 1.2, minHeight: big ? '8.6mm' : '4.4mm', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} className={big ? 'font-display' : undefined}>
        {value}
      </p>
      <p className="o-label o-foot" style={{ textAlign: 'left' }}>
        {label}
      </p>
    </div>
  );
}

/** A number that can be thrown. */
export function Throw({ desk, roll, children, style, className, label }: { desk: Desk; roll?: RollSpec; children: ReactNode; style?: CSSProperties; className?: string; label?: string }) {
  const tools = useTools(desk.live);
  if (!tools || !roll)
    return (
      <span className={className} style={style}>
        {children}
      </span>
    );
  return (
    <button type="button" className={cx('o-throw', className)} style={style} onClick={() => void tools.roll(roll)} data-tip={`Roll ${label ?? roll.label}`}>
      {children}
    </button>
  );
}

export function Stat({ desk, id, label, style, big, shield }: { desk: Desk; id: string; label?: string; style?: CSSProperties; big?: boolean; shield?: boolean }) {
  const stat = statOf(desk.sheet, id);
  const roll = desk.sheet.skills.find((one) => one.id === id)?.roll;
  return (
    <Box foot label={label ?? stat?.label ?? ''} className={cx(shield && 'o-shield')} style={{ textAlign: 'center', ...style }}>
      <Throw desk={desk} roll={roll} className="nums o-num" style={{ fontSize: (stat?.value.length ?? 0) > 5 ? '10.5pt' : big ? '22pt' : '16pt' }}>
        {stat?.value ?? ''}
      </Throw>
    </Box>
  );
}

/** Circles to mark, or a number where there are too many. */
export function Marks({ desk, vital, size = 3.9, square, diamond, wrap }: { desk: Desk; vital: Vital; size?: number; square?: boolean; diamond?: boolean; wrap?: number }) {
  const tools = useTools(desk.live);
  const now = vitalNow(desk.character, vital);
  const show = desk.live || desk.marked;
  if (vital.max > 24) return <Amount desk={desk} vital={vital} />;
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: '1.1mm', ...(wrap ? { width: `${wrap * (size + 1.1)}mm` } : {}) }}>
      {Array.from({ length: vital.max }, (_, i) => {
        const props = {
          className: cx('chip', square && 'o-square', diamond && 'o-diamond'),
          'data-on': show && i < now ? '' : undefined,
          style: { width: `${size}mm`, height: `${size}mm`, ['--mark' as string]: 'var(--ui-ink)' } as CSSProperties,
        };
        return tools ? <button key={i} type="button" {...props} aria-label={`${vital.label} ${i + 1}`} onClick={() => tools.patch({ vitals: { [vital.id]: i + 1 === now ? i : i + 1 } })} /> : <span key={i} {...props} />;
      })}
    </span>
  );
}

/** The number of now, to type on screen, to pencil in on paper. */
export function Amount({ desk, vital, style }: { desk: Desk; vital: Vital; style?: CSSProperties }) {
  const tools = useTools(desk.live);
  const now = vitalNow(desk.character, vital);
  if (tools)
    return (
      <input
        type="number"
        className="o-input nums"
        aria-label={vital.label}
        min={0}
        max={vital.max}
        value={isOpen(vital) && now === 0 ? '' : now}
        style={style}
        onFocus={(event) => event.target.select()}
        onChange={(event) => tools.patch({ vitals: { [vital.id]: Math.min(vital.max, Math.max(0, Math.round(Number(event.target.value) || 0))) } })}
      />
    );
  return (
    <span className="nums o-num" style={{ minHeight: '7mm', ...style }}>
      {desk.marked && !(isOpen(vital) && now === 0) ? now : ''}
    </span>
  );
}

/** Coins of each kind, kept with the hero. */
export function Coins({ desk, kinds, style }: { desk: Desk; kinds: { id: string; label: string }[]; style?: CSSProperties }) {
  const tools = useTools(desk.live);
  const { coins } = desk.character.sheet;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${kinds.length}, 1fr)`, gap: '1.2mm', ...style }}>
      {kinds.map(({ id, label }) => (
        <Box key={id} foot label={label} style={{ textAlign: 'center', padding: '0.4mm' }}>
          {tools ? (
            <input type="number" min={0} className="o-input nums" style={{ fontSize: '10pt', height: '5mm' }} aria-label={label} value={coins[id] || ''} onChange={(event) => tools.patch({ coins: { [id]: Math.max(0, Math.round(Number(event.target.value) || 0)) } })} />
          ) : (
            <span className="nums o-num" style={{ fontSize: '10pt', height: '5mm' }}>
              {(desk.marked && coins[id]) || ''}
            </span>
          )}
        </Box>
      ))}
    </div>
  );
}

const plain = (text: string) => text.replace(/\*\*|__|#{2,} ?|^#+ |^\s*[-*] /gm, '').replace(/(^|\W)[_*](\w[^_*]*)[_*](?=\W|$)/g, '$1$2').replace(/\s+/g, ' ').trim();
const brief = (text: string, most: number) => {
  const all = plain(text);
  if (all.length <= most) return all;
  const cut = all.slice(0, most);
  const stop = cut.lastIndexOf('. ');
  return stop > most * 0.45 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))} …`;
};

/** A name that opens its full words on screen. */
export function Word({ desk, title, text, note }: { desk: Desk; title: string; text: string; note?: string }) {
  if (!desk.live || !text) return <strong>{title}</strong>;
  return (
    <Popover
      label={title}
      className="max-h-[70vh] w-[26rem] overflow-y-auto"
      trigger={(props) => (
        <button type="button" {...props} className="o-word">
          {title}
        </button>
      )}
    >
      <div className="grid gap-2 p-1">
        <h3 className="text-lg font-bold">{title}</h3>
        <Markdown small>{text}</Markdown>
        {note && <p className="text-sm text-soft">{note}</p>}
      </div>
    </Popover>
  );
}

/** Abilities as on the official sheets: the name, and as many words as there is room for. */
export function FeatureList({ desk, features, columns = 1, max }: { desk: Desk; features: readonly Feature[]; columns?: number; max?: number }) {
  const words = features.length > 16 ? 70 : features.length > 9 ? 120 : features.length > 5 ? 190 : 320;
  return (
    <Fit lines watch={desk.sheet} {...(max ? { max } : {})}>
      <ul style={{ columns, columnGap: '4mm' }}>
        {features.map((feature, i) => (
          <li key={`${feature.id}-${i}`} style={{ breakInside: 'avoid', paddingBottom: '0.9mm' }}>
            <Word desk={desk} title={feature.name} text={feature.text} {...(feature.reference ? { note: sourceLine(feature.reference) } : {})} />
            {feature.uses && feature.uses.max <= 12 && <Used desk={desk} feature={feature} />} {brief(feature.text, words)}
          </li>
        ))}
      </ul>
    </Fit>
  );
}

function Used({ desk, feature }: { desk: Desk; feature: Feature }) {
  const tools = useTools(desk.live);
  const max = feature.uses!.max;
  const used = Math.min(max, desk.character.sheet.uses[feature.id] ?? 0);
  return (
    <span style={{ display: 'inline-flex', gap: '0.8mm', margin: '0 0.8mm', verticalAlign: 'middle' }}>
      {Array.from({ length: max }, (_, i) => {
        const on = (desk.live || desk.marked) && i < used ? '' : undefined;
        const style = { width: '2.6mm', height: '2.6mm' };
        return tools ? <button key={i} type="button" className="chip o-square" data-on={on} style={style} aria-label={`Used ${feature.name}, ${i + 1}`} onClick={() => tools.patch({ uses: { [feature.id]: i + 1 === used ? i : i + 1 } })} /> : <span key={i} className="chip o-square" data-on={on} style={style} />;
      })}
    </span>
  );
}

/** Weapons in a table: name, bonus, damage, notes. Empty rows stay for what is found later. */
export function Weapons({ desk, heads, rows, range }: { desk: Desk; heads: [string, string, string, string?]; rows: number; range?: boolean }) {
  const { attacks } = desk.sheet;
  const list = attacks.slice(0, Math.max(rows, 6));
  return (
    <table className="o-table">
      <thead>
        <tr>
          {heads.map((head) => head && <th key={head}>{head}</th>)}
        </tr>
      </thead>
      <tbody>
        {list.map((attack) => (
          <tr key={attack.id}>
            <td style={{ fontWeight: 600 }}>
              <Word desk={desk} title={attack.name} text={attack.text} />
              {range && <span style={{ fontWeight: 400, color: 'var(--ui-soft)' }}> {attack.range}</span>}
            </td>
            {heads[1] && <td className="nums">
              {attack.attack && (
                <Throw desk={desk} roll={attack.attack} style={{ fontWeight: 700 }}>
                  {attack.attack.target ? `${attack.attack.target.label} ${attack.attack.target.value}` : shownValue({ modifier: attack.attack.modifier })}
                </Throw>
              )}
            </td>}
            <td className="nums">
              {attack.damage && (
                <Throw desk={desk} roll={attack.damage} style={{ fontWeight: 600 }}>
                  {attack.damage.notation} {attack.damage.damageType}
                </Throw>
              )}
            </td>
            {heads[3] && <td style={{ fontSize: '6.8pt', lineHeight: 1.15 }}>{range ? brief(attack.text, 60) : [attack.range, brief(attack.text, 44)].filter(Boolean).join('. ')}</td>}
          </tr>
        ))}
        {Array.from({ length: Math.max(0, rows - list.length) }, (_, i) => (
          <tr key={i}>
            {heads.map((head) => head && <td key={head}>&nbsp;</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export interface Carried {
  key: string;
  name: string;
  note?: string;
  quantity: number;
}
export function carried(desk: Desk): Carried[] {
  const { sheet, character } = desk;
  const counts = (character.sheet.extra.counts ?? {}) as Record<string, number>;
  return [
    ...sheet.inventory.map((item, i) => ({ key: item.id ?? `${item.name}-${i}`, name: item.name, ...(item.note ? { note: item.note } : {}), quantity: counts[item.id ?? `${item.name}-${i}`] ?? item.quantity })),
    ...character.sheet.inventory.map(({ id, name, note, quantity }) => ({ key: id, name, ...(note ? { note } : {}), quantity })),
  ].filter((item) => item.quantity > 0);
}
const thing = (item: Carried) => `${item.quantity > 1 ? `${item.quantity} × ` : ''}${item.name}${item.note ? ` (${item.note})` : ''}`;

export function ThingList({ desk, columns = 1 }: { desk: Desk; columns?: number }) {
  return (
    <Fit lines watch={desk.sheet}>
      <ul style={{ columns, columnGap: '4mm' }}>
        {carried(desk).map((item, i) => (
          <li key={`${item.key}-${i}`} style={{ breakInside: 'avoid', borderBottom: '0.15mm solid var(--ui-line)' }}>
            {thing(item)}
          </li>
        ))}
      </ul>
    </Fit>
  );
}

/** Words of the player, or lines to write on. */
export function Written({ text, watch, lines }: { text: string; watch: unknown; lines?: boolean }) {
  if (!text.trim()) return <div className="o-lines" />;
  return (
    <Fit watch={[watch, text].join('')} max={8.8} {...(lines ? { lines } : {})}>
      <p style={{ whiteSpace: 'pre-line' }}>{text}</p>
    </Fit>
  );
}

export const optionsIn = (ruleset: Ruleset, collection: string, ids: readonly string[]): RuleOption[] => [...new Set(ids)].map((id) => ruleset.collections[collection]?.find((one) => one.id === id)).filter((one): one is RuleOption => one !== undefined);

/** A spell, card or song by name, with its words and its rulebook behind it. */
export const OptionWord = ({ desk, collection, option }: { desk: Desk; collection: string; option: RuleOption }) => (
  <Word desk={desk} title={option.name} text={[option.text ?? option.summary, ...(option.features ?? []).map((one) => `**${one.name}.** ${one.text}`)].join('\n\n')} note={sourceLine(sourceOf(desk.ruleset, collection, option))} />
);

/** The rulebooks behind this hero, for the foot of the page. */
export function booksOf(desk: Desk): string {
  const titles = new Set<string>();
  for (const { reference } of desk.sheet.features) if (reference) titles.add(reference.kind === 'original' ? 'made for this app' : reference.title);
  for (const group of desk.sheet.powers) for (const option of optionsIn(desk.ruleset, group.collection, group.ids)) {
    const reference = sourceOf(desk.ruleset, group.collection, option);
    titles.add(reference.kind === 'original' ? 'made for this app' : reference.title);
  }
  return [...titles].slice(0, 3).join(', ');
}
