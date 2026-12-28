import type { Character } from '@/core/types/character';
import type { DerivedSheet, RollSpec, RuleOption, Ruleset, Vital } from '@/rules/types';
import { Markdown } from '@/ui';
import { keyFacts } from '../creator/facets';
import { isName, shownValue, signed } from '../model';
import { skillGroups, skillName } from '../sheet/parts';
import { isOpen, isSlot, vitalNow } from '../sheet/state';
import { sourceLine, sourceOf } from '../Source';
import type { Piece } from './flow';
import { pieces } from './paginate';

/** What the parts of a printed sheet need. */
export interface Paper {
  character: Character;
  ruleset: Ruleset;
  sheet: DerivedSheet;
  /** Prints today's wounds and marks instead of empty boxes for a pencil. */
  marked: boolean;
}

export const optionsOf = (ruleset: Ruleset, group: DerivedSheet['powers'][number]) => [...new Set(group.ids)].map((id) => ruleset.collections[group.collection]?.find((one) => one.id === id)).filter((one): one is RuleOption => one !== undefined);

/** "+5", or what to roll and what to stay under. */
export function rollWords(spec: RollSpec): string {
  if (spec.target) return `${spec.notation}, ${spec.target.label} ${spec.target.value}`;
  return signed(spec.modifier);
}

function Heading({ children, first }: { children: string; first?: boolean }) {
  return (
    <div style={{ paddingTop: first ? 0 : '2mm', paddingBottom: '1.4mm' }}>
      <h2 style={{ borderBottom: '0.45mm solid var(--ui-accent)', paddingBottom: '0.9mm', color: 'var(--ui-accent-text)' }}>{children}</h2>
    </div>
  );
}

function VitalBox({ vital, paper }: { vital: Vital; paper: Paper }) {
  const now = vitalNow(paper.character, vital);
  const pips = vital.max <= 24;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '3mm', paddingBottom: '2.1mm' }}>
      <div style={{ width: '24mm', flexShrink: 0 }}>
        <h3>{vital.label}</h3>
        {!pips && <p style={{ fontSize: '7.4pt', color: 'var(--ui-soft)' }}>of {vital.max}</p>}
        {pips && vital.start > 0 && vital.start < vital.max && <p style={{ fontSize: '7.4pt', color: 'var(--ui-soft)' }}>starts at {vital.start}</p>}
      </div>
      {pips ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.1mm', ['--mark' as string]: vital.color }}>
          {Array.from({ length: vital.max }, (_, i) => (
            <span key={i} className="chip" data-on={paper.marked && i < now ? '' : undefined} />
          ))}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: '2mm', flex: 1 }}>
          <div className="box nums" style={{ flex: 1.6, height: '10mm', borderColor: vital.color, padding: '0.6mm 1.4mm', fontSize: '15pt', fontWeight: 700 }}>
            <p style={{ fontSize: '6.6pt', fontWeight: 400, lineHeight: 1, color: 'var(--ui-soft)' }}>Now</p>
            {paper.marked && <span style={{ lineHeight: 1 }}>{now}</span>}
          </div>
          <div className="box" style={{ flex: 1, height: '10mm', padding: '0.6mm 1.4mm' }}>
            <p style={{ fontSize: '6.6pt', lineHeight: 1, color: 'var(--ui-soft)' }}>For a while</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** The left column of the first page: what goes up and down, and what to hit things with. */
export function fightPieces(paper: Paper): Piece[] {
  const { sheet } = paper;
  // The box "For a while" beside the Hit Points stands for temporary ones.
  const vitals = sheet.vitals.filter((vital) => vital.max > 0 && !isSlot(vital) && !isOpen(vital));
  const slots = sheet.vitals.filter((vital) => vital.max > 0 && isSlot(vital));
  const out: Piece[] = [];
  if (vitals.length) {
    out.push({ key: 'vitals-title', node: <Heading first>Keep track</Heading>, withNext: true });
    vitals.forEach((vital) => out.push({ key: `vital-${vital.id}`, node: <VitalBox vital={vital} paper={paper} /> }));
  }
  if (sheet.attacks.length) {
    out.push({ key: 'attacks-title', node: <Heading>Attacks</Heading>, withNext: true });
    sheet.attacks.forEach((attack, i) =>
      out.push({
        key: `attack-${attack.id}-${i}`,
        node: (
          <div style={{ paddingBottom: '2mm' }}>
            <div className="box" style={{ padding: '1.5mm 2mm' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '2.5mm' }}>
                <h3 style={{ flex: 1 }}>{attack.name}</h3>
                {attack.range && <span style={{ fontSize: '7.6pt', color: 'var(--ui-soft)' }}>{attack.range}</span>}
              </div>
              <p className="nums" style={{ display: 'flex', flexWrap: 'wrap', columnGap: '5mm' }}>
                {attack.attack && (
                  <span>
                    Attack <strong>{rollWords(attack.attack)}</strong>
                  </span>
                )}
                {attack.damage && (
                  <span>
                    Damage <strong>{attack.damage.notation}</strong>
                    {attack.damage.damageType && ` ${attack.damage.damageType}`}
                  </span>
                )}
              </p>
              {attack.text && (
                <div style={{ fontSize: '7.8pt', color: 'var(--ui-soft)' }}>
                  <Markdown>{attack.text}</Markdown>
                </div>
              )}
            </div>
          </div>
        ),
      }),
    );
  }
  if (slots.length) {
    out.push({ key: 'slots-title', node: <Heading>Spell slots</Heading>, withNext: true });
    slots.forEach((vital) => out.push({ key: `vital-${vital.id}`, node: <VitalBox vital={vital} paper={paper} /> }));
  }
  return out;
}

/** The right column of the first page: skills and the bag. */
export function bagPieces(paper: Paper): Piece[] {
  const { sheet, character } = paper;
  const out: Piece[] = [];
  skillGroups(sheet).forEach(({ title, group, count }, at) => {
    out.push({ key: `skills-title-${title}`, node: <Heading first={at === 0}>{title}</Heading>, withNext: true });
    const two = count > 5;
    out.push({
      key: `skills-${title}`,
      node: (
        <ul style={{ columns: two ? 2 : 1, columnGap: '5mm', paddingBottom: '1mm' }}>
          {sheet.skills.filter((skill) => skill.group === group).map((skill) => (
            <li key={skill.id} style={{ display: 'flex', alignItems: 'center', gap: '1.6mm', breakInside: 'avoid', borderBottom: '0.2mm solid var(--ui-line)', padding: '0.55mm 0' }}>
              <span className="chip" data-on={skill.trained >= 1 ? '' : undefined} style={{ width: '2.5mm', height: '2.5mm', ...(skill.trained === 0.5 ? { background: 'linear-gradient(90deg, var(--ui-ink) 50%, transparent 50%)' } : {}), ...(skill.trained === 2 ? { outline: '0.3mm solid var(--ui-ink)', outlineOffset: '0.4mm' } : {}) }} />
              <span style={{ flex: 1 }}>{skillName(skill)}</span>
              <strong className="nums">{shownValue(skill)}</strong>
            </li>
          ))}
        </ul>
      ),
    });
  });
  const counts = (character.sheet.extra.counts ?? {}) as Record<string, number>;
  const things = [
    ...sheet.inventory.map((item, i) => ({ name: item.name, note: item.note, quantity: counts[item.id ?? `${item.name}-${i}`] ?? item.quantity })),
    ...character.sheet.inventory.map(({ name, note, quantity }) => ({ name, note, quantity })),
  ].filter((item) => item.quantity > 0);
  out.push({ key: 'things-title', node: <Heading first={!sheet.skills.length}>Things you carry</Heading>, withNext: true });
  things.forEach((item, i) =>
    out.push({
      key: `thing-${i}`,
      node: (
        <p style={{ display: 'flex', alignItems: 'baseline', gap: '1.8mm', padding: '0.4mm 0' }}>
          <span className="square" style={{ flexShrink: 0, alignSelf: 'center' }} />
          <span style={{ flex: 1 }}>
            {item.name}
            {item.note && <span style={{ color: 'var(--ui-soft)' }}> {item.note}</span>}
          </span>
          {item.quantity > 1 && <strong className="nums">{item.quantity}</strong>}
        </p>
      ),
    }),
  );
  return out;
}

/** Everything that has words to read: abilities, spells without cards, the story, what one can use. */
export function textPieces(paper: Paper, powers: boolean): Piece[] {
  const { sheet, ruleset, character } = paper;
  const out: Piece[] = [];
  const long = (key: string, title: string, aside: string | undefined, text: string, uses?: { max: number; per: string }, source?: string) => {
    const parts = pieces(text);
    const from = source && <p style={{ fontSize: '6.9pt', color: 'var(--ui-soft)', lineHeight: 1.25 }}>{source}</p>;
    const foot = (last: boolean) => ({ paddingBottom: last ? '2.6mm' : '1.1mm' });
    out.push({
      key,
      // "You can do the following:" stays with what follows.
      withNext: parts.length > 1 && /:\W*$/.test(parts[0]!),
      node: (
        <div style={foot(parts.length <= 1)}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '2.5mm' }}>
            <h3 style={{ flex: 1 }}>{title}</h3>
            {aside && <span style={{ fontSize: '7.4pt', color: 'var(--ui-soft)' }}>{aside}</span>}
          </div>
          {uses && (
            <p style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1mm', padding: '0.6mm 0' }}>
              {uses.max <= 12 ? Array.from({ length: uses.max }, (_, i) => <span key={i} className="square" data-on="" />) : <strong className="nums">{uses.max} uses</strong>}
              <span style={{ fontSize: '7.6pt', color: 'var(--ui-soft)', marginLeft: '1mm' }}>back after: {uses.per}</span>
            </p>
          )}
          {parts[0] && <Markdown className="!gap-1.5">{parts[0]}</Markdown>}
          {parts.length <= 1 && from}
        </div>
      ),
    });
    parts.slice(1).forEach((part, i) =>
      out.push({
        key: `${key}-${i + 1}`,
        node: (
          <div style={foot(i === parts.length - 2)}>
            <Markdown className="!gap-1.5">{part}</Markdown>
            {i === parts.length - 2 && from}
          </div>
        ),
      }),
    );
  };
  if (sheet.features.length) {
    out.push({ key: 'features-title', node: <Heading>What you can do</Heading>, withNext: true });
    sheet.features.forEach((feature, i) => long(`feature-${feature.id}-${i}`, feature.name, feature.source, feature.text, feature.uses, feature.reference && sourceLine(feature.reference)));
  }
  if (powers) {
    for (const group of sheet.powers) {
      const options = optionsOf(ruleset, group);
      if (!options.length) continue;
      out.push({ key: `power-title-${group.label}`, node: <Heading>{group.label}</Heading>, withNext: true });
      options.forEach((option, i) => long(`power-${group.label}-${option.id}-${i}`, option.name, keyFacts(ruleset, group.collection, option).join(' · '), textOf(option), undefined, sourceLine(sourceOf(ruleset, group.collection, option))));
    }
  }
  const lists = sheet.proficiencies.filter((one) => one.values.length);
  if (lists.length) {
    out.push({ key: 'prof-title', node: <Heading>What you know and can use</Heading>, withNext: true });
    lists.forEach((one) =>
      out.push({
        key: `prof-${one.label}`,
        node: (
          <p style={{ paddingBottom: '1.6mm' }}>
            <strong>{one.label}:</strong> {one.values.join(', ')}
          </p>
        ),
      }),
    );
  }
  const answers = ruleset
    .steps(character.choices)
    .flatMap((step) => step.fields)
    .filter((field) => field.kind === 'text' && !isName(field))
    .map((field) => ({ id: field.id, label: field.label, text: character.choices[field.id] }))
    .filter((one): one is { id: string; label: string; text: string } => typeof one.text === 'string' && one.text.trim() !== '');
  if (answers.length) {
    out.push({ key: 'story-title', node: <Heading>Your story</Heading>, withNext: true });
    answers.forEach(({ id, label, text }) => long(`story-${id}`, label, undefined, text));
  }
  if (character.sheet.notes.trim()) {
    out.push({ key: 'notes-title', node: <Heading>Notes</Heading>, withNext: true });
    pieces(character.sheet.notes).forEach((part, i) =>
      out.push({
        key: `notes-${i}`,
        node: <p style={{ whiteSpace: 'pre-line', paddingBottom: '1.6mm' }}>{part}</p>,
      }),
    );
  }
  return out;
}

/** The full words of an option. Domain cards and songs keep theirs in features. */
export function textOf(option: RuleOption): string {
  const own = option.text ?? '';
  const more = (option.features ?? []).filter((feature) => !own.includes(feature.text)).map((feature) => (option.features!.length === 1 && !own ? feature.text : `**${feature.name}**\n${feature.text}`));
  return [own, ...more].filter(Boolean).join('\n\n') || option.summary;
}
