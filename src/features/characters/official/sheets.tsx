import type { CSSProperties, ReactNode } from 'react';
import type { GameMeta, RuleOption } from '@/rules/types';
import { facetText } from '../creator/facets';
import { shownValue } from '../model';
import type { PaperSize } from '../print/Pages';
import { Page } from '../print/Pages';
import { skillName } from '../sheet/parts';
import { isSlot } from '../sheet/state';
import { Amount, answer, booksOf, Box, Coins, carried, chosen, type Desk, FeatureList, Line, Marks, optionsIn, OptionWord, Stat, statOf, ThingList, Throw, vitalOf, Weapons, Written } from './parts';

/**
 * Sheets that are laid out like the official ones of each game: the same boxes in the same places, so that people who
 * know the printed sheet find everything at once. Drawn from scratch, without artwork, logos or rules texts of the publishers.
 */
type SheetPage = (props: { desk: Desk }) => ReactNode;

const col = (gap = 2, style?: CSSProperties): CSSProperties => ({ display: 'flex', flexDirection: 'column', gap: `${gap}mm`, minHeight: 0, minWidth: 0, ...style });
const row = (gap = 2, style?: CSSProperties): CSSProperties => ({ display: 'flex', gap: `${gap}mm`, minWidth: 0, ...style });
const grid = (columns: string, gap = 2, style?: CSSProperties): CSSProperties => ({ display: 'grid', gridTemplateColumns: columns, gap: `${gap}mm`, minHeight: 0, ...style });
const grow = (n = 1): CSSProperties => ({ flex: n, minHeight: 0, display: 'flex', flexDirection: 'column' });

const COINS_5E = [
  { id: 'cp', label: 'CP' },
  { id: 'sp', label: 'SP' },
  { id: 'ep', label: 'EP' },
  { id: 'gp', label: 'GP' },
  { id: 'pp', label: 'PP' },
];

/** The dot, the number and the name of a skill or saving throw. */
function Skill({ desk, skill, name, plain }: { desk: Desk; skill: Desk['sheet']['skills'][number]; name?: string; plain?: boolean }) {
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: '1.1mm', lineHeight: 1.18 }}>
      {!plain && <span className="chip" data-on={skill.trained >= 1 ? '' : undefined} style={{ width: '2.3mm', height: '2.3mm', flexShrink: 0, ...(skill.trained === 0.5 ? { background: 'linear-gradient(90deg, var(--ui-ink) 50%, transparent 50%)' } : {}), ...(skill.trained === 2 ? { outline: '0.25mm solid var(--ui-ink)', outlineOffset: '0.3mm' } : {}) }} />}
      <Throw desk={desk} roll={skill.roll} label={skill.label} className="nums" style={{ minWidth: '6mm', whiteSpace: 'nowrap', textAlign: 'center', fontWeight: 700, borderBottom: '0.2mm solid var(--ui-line-strong)' }}>
        {shownValue(skill)}
      </Throw>
      <span>{name ?? skillName(skill)}</span>
    </li>
  );
}

const profs = (desk: Desk, test?: RegExp, not?: RegExp) => desk.sheet.proficiencies.filter((one) => one.values.length && (!test || test.test(one.label)) && !(not && not.test(one.label)));
const ProfList = ({ list }: { list: Desk['sheet']['proficiencies'] }) =>
  list.map((one) => (
    <p key={one.label} style={{ fontSize: '7.6pt', lineHeight: 1.25, paddingBottom: '0.6mm' }}>
      <strong>{one.label}:</strong> {one.values.join(', ')}
    </p>
  ));

function Death({ desk }: { desk: Desk }) {
  const good = vitalOf(desk.sheet, 'death-successes');
  const bad = vitalOf(desk.sheet, 'death-failures');
  return (
    <Box foot label="Death saves" style={{ ...col(1), justifyContent: 'center', alignItems: 'center' }}>
      {([['Successes', good], ['Failures', bad]] as const).map(
        ([label, vital]) =>
          vital && (
            <div key={label} style={{ ...row(1.2), alignItems: 'center', justifyContent: 'space-between', width: '100%', fontSize: '6.8pt' }}>
              {label}
              <Marks desk={desk} vital={vital} size={2.6} />
            </div>
          ),
      )}
    </Box>
  );
}

const kindOf = (desk: Desk) => ({
  species: chosen(desk.ruleset, desk.character, 'species', 'lineage'),
  className: chosen(desk.ruleset, desk.character, 'class'),
  subclass: chosen(desk.ruleset, desk.character, 'subclass'),
  background: chosen(desk.ruleset, desk.character, 'background'),
});

/** Which abilities come from the class, the people, a feat. The sheet says it in the line under each. */
function split(desk: Desk) {
  const { className, subclass, species } = kindOf(desk);
  const has = (names: string) => names.split(', ').filter(Boolean);
  const ofClass = [...has(className), ...has(subclass)];
  const ofKind = has(species);
  const mine = desk.sheet.features;
  const from = (names: string[]) => (source = '') => names.some((name) => source.toLowerCase().includes(name.toLowerCase()));
  const cls = mine.filter((one) => from(ofClass)(one.source));
  const kind = mine.filter((one) => !cls.includes(one) && from(ofKind)(one.source));
  return { cls, kind, other: mine.filter((one) => !cls.includes(one) && !kind.includes(one)) };
}

/* ------------------------------------------------------------------ D&D, 2024 */

function Ability2024({ desk, id }: { desk: Desk; id: string }) {
  const trait = desk.sheet.traits.find((one) => one.id === id)!;
  const skills = desk.sheet.skills.filter((one) => one.trait === id);
  const save = skills.find((one) => one.group);
  return (
    <Box label={trait.label} strong>
      <div style={{ ...row(2), alignItems: 'center', justifyContent: 'center', paddingBottom: '1mm' }}>
        <Throw desk={desk} roll={trait.roll} label={trait.label} className="nums o-round" style={{ fontSize: '15pt' }}>
          {shownValue(trait)}
        </Throw>
        <span style={{ textAlign: 'center' }}>
          <span className="nums o-num" style={{ fontSize: '11pt' }}>
            {trait.score}
          </span>
          <span className="o-label o-foot">Score</span>
        </span>
      </div>
      <ul style={{ fontSize: '7.6pt', display: 'grid', gap: '0.7mm', borderTop: '0.2mm solid var(--ui-line)', paddingTop: '1mm' }}>
        {save && <Skill desk={desk} skill={save} name="Saving Throw" />}
        {skills.filter((one) => !one.group).map((skill) => (
          <Skill key={skill.id} desk={desk} skill={skill} />
        ))}
      </ul>
    </Box>
  );
}

const Front2024: SheetPage = ({ desk }) => {
  const { sheet, character } = desk;
  const { species, className, subclass, background } = kindOf(desk);
  const hp = vitalOf(sheet, 'hp');
  const temp = sheet.vitals.find((one) => one.id === 'temp-hp');
  const dice = vitalOf(sheet, 'hit-dice');
  const inspired = vitalOf(sheet, 'inspiration');
  const { cls, kind, other } = split(desk);
  return (
    <div style={{ ...col(2.4), flex: 1 }}>
      <header style={{ ...grid('1fr 19mm 47mm 18mm 25mm', 2), height: '31mm' }}>
        <Box strong style={{ ...col(0.8), justifyContent: 'space-between' }}>
          <div style={row(2)}>
            <Line label="Character name" value={character.name} big style={{ flex: 1 }} />
            <div className="o-round nums" style={{ width: '13mm', height: '13mm', fontSize: '15pt', flexDirection: 'column', lineHeight: 0.9 }}>
              {sheet.level}
              <span style={{ fontSize: '5.6pt', fontWeight: 400 }}>Level</span>
            </div>
          </div>
          <div style={grid('1fr 1fr', 0.8)}>
            <Line label="Background" value={background} />
            <Line label="Class" value={className} />
            <Line label="Species" value={species} />
            <Line label="Subclass" value={subclass} />
          </div>
        </Box>
        <Stat desk={desk} id="ac" label="Armor Class" big shield style={{ alignContent: 'center' }} />
        <Box label="Hit points" style={{ ...grid('1.4fr 1fr', 1.2), gridTemplateRows: 'auto 1fr 1fr' }} className="o-wide">
          <Box foot label="Current" style={{ gridRow: 'span 2', textAlign: 'center' }}>
            {hp && <Amount desk={desk} vital={hp} style={{ fontSize: '21pt' }} />}
          </Box>
          <Box foot label="Temp" style={{ textAlign: 'center', padding: '0.3mm' }}>
            {temp && <Amount desk={desk} vital={temp} style={{ fontSize: '10pt', minHeight: '4mm' }} />}
          </Box>
          <Box foot label="Max" style={{ textAlign: 'center', padding: '0.3mm' }}>
            <span className="nums o-num" style={{ fontSize: '11pt' }}>{hp?.max}</span>
          </Box>
        </Box>
        <Box foot label={dice?.label ?? 'Hit Dice'} style={{ textAlign: 'center' }}>
          {dice && <Amount desk={desk} vital={dice} style={{ fontSize: '13pt' }} />}
          <p style={{ fontSize: '7pt' }}>of {dice?.max ?? 0}</p>
        </Box>
        <Death desk={desk} />
      </header>
      <div style={{ ...grid('64mm 1fr', 2.6), flex: 1 }}>
        <div style={col(2)}>
          <div style={{ ...grid('1fr 1fr', 2), flex: 1 }}>
            <div style={col(2)}>
              <Stat desk={desk} id="proficiency" label="Proficiency bonus" big />
              {['str', 'dex', 'con'].map((id) => (
                <Ability2024 key={id} desk={desk} id={id} />
              ))}
              <Box foot label="Heroic Inspiration" style={{ textAlign: 'center' }}>
                {inspired && <Marks desk={desk} vital={inspired} size={6} diamond />}
              </Box>
            </div>
            <div style={col(2)}>
              {['int', 'wis', 'cha'].map((id) => (
                <Ability2024 key={id} desk={desk} id={id} />
              ))}
            </div>
          </div>
          <Box label="Equipment training and proficiencies">
            <ProfList list={profs(desk, undefined, /language/i)} />
          </Box>
        </div>
        <div style={col(2)}>
          <div style={grid('repeat(4, 1fr)', 2)}>
            <Stat desk={desk} id="initiative" />
            <Stat desk={desk} id="speed" />
            <Box foot label="Size" style={{ textAlign: 'center' }}>
              <span className="o-num" style={{ fontSize: '11pt', textTransform: 'capitalize' }}>{sheet.size}</span>
            </Box>
            <Stat desk={desk} id="passive-perception" />
          </div>
          <Box label="Weapons and damage cantrips">
            <Weapons desk={desk} heads={['Name', 'Atk bonus / DC', 'Damage and type', 'Notes']} rows={5} />
          </Box>
          <Box label="Class features" style={grow(2.2)}>
            <FeatureList desk={desk} features={cls} columns={2} />
          </Box>
          <div style={{ ...grid('1fr 1fr', 2), flex: 1 }}>
            <Box label="Species traits" style={grow()}>
              <FeatureList desk={desk} features={kind} />
            </Box>
            <Box label="Feats" style={grow()}>
              <FeatureList desk={desk} features={other} />
            </Box>
          </div>
        </div>
      </div>
    </div>
  );
};

const spellsOf = (desk: Desk): RuleOption[] => {
  const ids = desk.sheet.powers.filter((group) => group.collection === 'spells').flatMap((group) => group.ids);
  return optionsIn(desk.ruleset, 'spells', ids).sort((a, b) => Number(a.facets.level ?? 0) - Number(b.facets.level ?? 0) || a.name.localeCompare(b.name));
};
const lineOf = (option: RuleOption, label: string) => new RegExp(`\\**${label}:?\\**:?\\s*([^\\n]+)`, 'i').exec(option.text ?? '')?.[1]?.replace(/[*\\]/g, '').trim();
const castTime = (desk: Desk, option: RuleOption) => lineOf(option, 'Casting time') ?? (option.facets.time ? facetText(desk.ruleset, String(option.facets.time)) : '');

const slotsOf = (desk: Desk) => desk.sheet.vitals.filter((vital) => vital.max > 0 && isSlot(vital));

const Back2024: SheetPage = ({ desk }) => {
  const { sheet, character } = desk;
  const spells = spellsOf(desk);
  const slots = slotsOf(desk);
  return (
    <div style={{ ...grid('1fr 57mm', 2.6), flex: 1 }}>
      <div style={col(2)}>
        <div style={grid('1.1fr 0.75fr 0.75fr 2.2fr', 2)}>
          <Box foot label="Spellcasting ability" style={{ textAlign: 'center' }}>
            <span className="o-num" style={{ fontSize: '10pt' }}>{statOf(sheet, 'spell-dc')?.detail?.replace(/^With (your )?|\.$/g, '') ?? ''}</span>
          </Box>
          <Stat desk={desk} id="spell-dc" label="Spell save DC" />
          <Stat desk={desk} id="spell-attack" label="Spell attack bonus" />
          <Box label="Spell slots">
            <div style={{ display: 'grid', gridTemplateColumns: slots.length > 4 ? '1fr 1fr' : '1fr', gap: '0.8mm 2mm', fontSize: '7pt' }}>
              {slots.map((vital) => (
                <div key={vital.id} style={{ ...row(1.4), alignItems: 'center' }}>
                  <span style={{ flex: 1, whiteSpace: 'nowrap' }}>{vital.label.replace(/ ?(spell )?slots?/i, '') || vital.label}</span>
                  <Marks desk={desk} vital={vital} size={2.3} diamond />
                </div>
              ))}
            </div>
          </Box>
        </div>
        <Box label="Cantrips and prepared spells" style={grow()}>
          <table className="o-table" style={{ tableLayout: 'fixed', ...(spells.length > 24 && { fontSize: '6.6pt' }) }}>
            <colgroup>
              {['8mm', '27mm', '18mm', '15mm', '10mm', 'auto'].map((width, i) => (
                <col key={i} style={{ width }} />
              ))}
            </colgroup>
            <thead>
              <tr>
                {['Level', 'Name', 'Casting time', 'Range', 'C R M', 'Notes'].map((head) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spells.slice(0, 44).map((spell) => (
                <tr key={spell.id}>
                  <td className="nums">{Number(spell.facets.level ?? 0)}</td>
                  <td style={{ fontWeight: 600 }}>
                    <OptionWord desk={desk} collection="spells" option={spell} />
                  </td>
                  <td>{castTime(desk, spell).split(',')[0]}</td>
                  <td>{lineOf(spell, 'Range')}</td>
                  <td>{[spell.facets.concentration && 'C', spell.facets.ritual && 'R', /material/i.test(lineOf(spell, 'You need') ?? '') && 'M'].filter(Boolean).join(' ')}</td>
                  <td>
                    <span className="o-one">{spell.summary}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="o-lines" />
        </Box>
      </div>
      <div style={col(2)}>
        <Box label="Appearance" style={{ ...grow(1.2) }}>
          {desk.portrait && <img src={desk.portrait} alt="" style={{ width: '100%', height: '44mm', objectFit: 'cover', borderRadius: '1mm', marginBottom: '1mm' }} />}
          <Written text={answer(character, 'appearance')} watch="appearance" />
        </Box>
        <Box label="Backstory and personality" style={grow(1.5)}>
          <Written text={answer(character, 'personality', 'goal', 'story')} watch="story" />
        </Box>
        <Box foot label="Alignment" style={{ textAlign: 'center' }}>
          <span className="o-num" style={{ fontSize: '9.5pt' }}>{chosen(desk.ruleset, character, 'alignment') || answer(character, 'alignment')}</span>
        </Box>
        <Box label="Languages">
          <p style={{ fontSize: '8pt', minHeight: '8mm' }}>{profs(desk, /language/i).flatMap((one) => one.values).join(', ')}</p>
        </Box>
        <Box label="Equipment" style={grow(1.7)}>
          <ThingList desk={desk} />
        </Box>
        <Box label="Coins">
          <Coins desk={desk} kinds={COINS_5E} />
        </Box>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ D&D, 2014 */

const Front2014: SheetPage = ({ desk }) => {
  const { sheet, character } = desk;
  const { species, className, background } = kindOf(desk);
  const hp = vitalOf(sheet, 'hp');
  const temp = sheet.vitals.find((one) => one.id === 'temp-hp');
  const dice = vitalOf(sheet, 'hit-dice');
  const inspired = vitalOf(sheet, 'inspiration');
  const saves = sheet.skills.filter((one) => one.group);
  const skills = sheet.skills.filter((one) => !one.group);
  return (
    <div style={{ ...col(3), flex: 1 }}>
      <header style={grid('70mm 1fr', 2.5)}>
        <Box strong style={{ alignContent: 'center' }}>
          <Line label="Character name" value={character.name} big />
        </Box>
        <Box style={{ ...grid('1.25fr 1fr 1fr', 1.4) }}>
          <Line label="Class and level" value={`${className} ${sheet.level}`} />
          <Line label="Background" value={background} />
          <Line label="Player name" value={character.playerName ?? ''} />
          <Line label="Race" value={species} />
          <Line label="Alignment" value={chosen(desk.ruleset, character, 'alignment')} />
          <Line label="Experience points" value="" />
        </Box>
      </header>
      <div style={{ ...grid('1fr 1fr 1fr', 3), flex: 1 }}>
        <div style={col(2.2)}>
          <div style={{ ...grid('18mm 1fr', 2.2) }}>
            <div style={{ ...col(2), background: 'var(--ui-raised)', borderRadius: '2.4mm', padding: '1.4mm', justifyContent: 'space-between' }}>
              {sheet.traits.map((trait) => (
                <div key={trait.id} className="o-box" style={{ textAlign: 'center', padding: '0.8mm 0 0', position: 'relative', marginBottom: '2.2mm', background: '#fff' }}>
                  <p style={{ fontSize: '5.8pt', fontWeight: 600 }}>{trait.label}</p>
                  <Throw desk={desk} roll={trait.roll} label={trait.label} className="nums o-num" style={{ fontSize: '17pt' }}>
                    {shownValue(trait)}
                  </Throw>
                  <span className="nums o-round" style={{ width: '7.6mm', height: '5mm', fontSize: '8pt', margin: '0 auto -2.4mm' }}>
                    {trait.score}
                  </span>
                </div>
              ))}
            </div>
            <div style={col(2)}>
              <div style={{ ...row(1.6), alignItems: 'center' }}>
                <Box style={{ width: '8mm', height: '8mm', display: 'grid', placeItems: 'center', padding: 0 }}>{inspired && <Marks desk={desk} vital={inspired} size={4.4} />}</Box>
                <span className="o-side">Inspiration</span>
              </div>
              <div style={{ ...row(1.6), alignItems: 'center' }}>
                <span className="o-round nums" style={{ width: '9mm', height: '9mm', fontSize: '11pt' }}>{statOf(sheet, 'proficiency')?.value}</span>
                <span className="o-side">Proficiency bonus</span>
              </div>
              <Box foot label="Saving throws">
                <ul style={{ fontSize: '7.4pt', display: 'grid', gap: '0.55mm' }}>
                  {saves.map((skill) => (
                    <Skill key={skill.id} desk={desk} skill={skill} />
                  ))}
                </ul>
              </Box>
              <Box foot label="Skills" style={{ flex: 1 }}>
                <ul style={{ fontSize: '7.2pt', display: 'grid', gap: '0.55mm' }}>
                  {skills.map((skill) => (
                    <Skill key={skill.id} desk={desk} skill={skill} />
                  ))}
                </ul>
              </Box>
            </div>
          </div>
          <Box style={{ ...row(2), alignItems: 'center' }}>
            <span className="o-round nums" style={{ width: '9mm', height: '7mm', fontSize: '11pt' }}>{statOf(sheet, 'passive-perception')?.value}</span>
            <span className="o-side">Passive wisdom (perception)</span>
          </Box>
          <Box foot label="Other proficiencies and languages" style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <ProfList list={profs(desk)} />
          </Box>
        </div>
        <div style={col(2.2)}>
          <div style={{ ...col(2), background: 'var(--ui-raised)', borderRadius: '2.4mm', padding: '2mm' }}>
            <div style={grid('1fr 1fr 1fr', 2)}>
              <Stat desk={desk} id="ac" label="Armor class" shield />
              <Stat desk={desk} id="initiative" />
              <Stat desk={desk} id="speed" />
            </div>
            <Box foot label="Current hit points" style={{ textAlign: 'center' }}>
              <p style={{ ...row(1.5), fontSize: '7pt', color: 'var(--ui-soft)' }}>
                Hit point maximum <strong className="nums" style={{ flex: 1, textAlign: 'left', color: 'var(--ui-ink)', borderBottom: '0.2mm solid var(--ui-line-strong)' }}>{hp?.max}</strong>
              </p>
              {hp && <Amount desk={desk} vital={hp} style={{ fontSize: '20pt', minHeight: '10mm' }} />}
            </Box>
            <Box foot label="Temporary hit points" style={{ textAlign: 'center' }}>
              {temp && <Amount desk={desk} vital={temp} style={{ fontSize: '14pt', minHeight: '7mm' }} />}
            </Box>
            <div style={grid('1fr 1.2fr', 2)}>
              <Box foot label={dice?.label ?? 'Hit dice'} style={{ textAlign: 'center' }}>
                <p style={{ fontSize: '7pt', color: 'var(--ui-soft)', textAlign: 'left' }}>Total {dice?.max}</p>
                {dice && <Amount desk={desk} vital={dice} style={{ fontSize: '12pt' }} />}
              </Box>
              <Death desk={desk} />
            </div>
          </div>
          <Box foot label="Attacks and spellcasting" style={{ ...grow(1) }}>
            <Weapons desk={desk} heads={['Name', 'Atk bonus', 'Damage / type']} rows={3} />
            <div style={{ marginTop: '1.4mm', fontSize: '7.6pt' }}>
              {(['spell-dc', 'spell-attack'] as const).map((id) => {
                const stat = statOf(sheet, id);
                return stat ? <p key={id}>{stat.label}: <strong className="nums">{stat.value}</strong></p> : null;
              })}
            </div>
            <div className="o-lines" />
          </Box>
          <Box foot label="Equipment" style={{ ...grow(1.25) }}>
            <div style={{ ...row(2), flex: 1, minHeight: 0 }}>
              <Coins desk={desk} kinds={COINS_5E} style={{ gridTemplateColumns: '11mm', alignContent: 'start', gap: '0.8mm' }} />
              <ThingList desk={desk} />
            </div>
          </Box>
        </div>
        <div style={col(2.2)}>
          <div style={{ ...col(1.8), background: 'var(--ui-raised)', borderRadius: '2.4mm', padding: '2mm', flex: 1.1 }}>
            {(
              [
                ['Personality traits', answer(character, 'personality')],
                ['Ideals', answer(character, 'goal')],
                ['Bonds', ''],
                ['Flaws', ''],
              ] as const
            ).map(([label, text]) => (
              <Box key={label} foot label={label} style={grow(label === 'Personality traits' ? 1.4 : 1)}>
                <Written text={text} watch={label} />
              </Box>
            ))}
          </div>
          <Box foot label="Features and traits" style={grow(1.5)}>
            <FeatureList desk={desk} features={sheet.features} />
          </Box>
        </div>
      </div>
    </div>
  );
};

const Story2014: SheetPage = ({ desk }) => {
  const { character, sheet } = desk;
  return (
    <div style={{ ...col(3), flex: 1 }}>
      <header style={grid('70mm 1fr', 2.5)}>
        <Box strong style={{ alignContent: 'center' }}>
          <Line label="Character name" value={character.name} big />
        </Box>
        <Box style={grid('1fr 1fr 1fr', 1.4)}>
          {['Age', 'Height', 'Weight', 'Eyes', 'Skin', 'Hair'].map((label) => (
            <Line key={label} label={label} value="" />
          ))}
        </Box>
      </header>
      <div style={{ ...grid('1fr 2fr', 3), flex: 1 }}>
        <div style={col(3)}>
          <Box foot label="Character appearance" style={grow(1)}>
            {(desk.body ?? desk.portrait) && <img src={desk.body ?? desk.portrait} alt="" style={{ width: '100%', flex: 1, minHeight: 0, objectFit: 'contain' }} />}
            {answer(character, 'appearance') && <p style={{ fontSize: '7.6pt', lineHeight: 1.2 }}>{answer(character, 'appearance')}</p>}
          </Box>
          <Box foot label="Character backstory" style={grow(1.4)}>
            <Written text={answer(character, 'story')} watch="story" />
          </Box>
        </div>
        <div style={col(3)}>
          <Box foot label="Allies and organizations" style={grow(1)}>
            <div className="o-lines" />
          </Box>
          <Box foot label="Additional features and traits" style={grow(1.2)}>
            <FeatureList desk={desk} features={sheet.features.slice(8)} columns={2} />
          </Box>
          <Box foot label="Treasure" style={grow(0.7)}>
            <Written text={character.sheet.notes} watch="notes" />
          </Box>
        </div>
      </div>
    </div>
  );
};

const Spells2014: SheetPage = ({ desk }) => {
  const { sheet } = desk;
  const { className } = kindOf(desk);
  const spells = spellsOf(desk);
  const slots = slotsOf(desk);
  const level = (n: number) => {
    const own = spells.filter((one) => Number(one.facets.level ?? 0) === n);
    const vital = slots.find((one) => one.id.endsWith(`-${n}`) || one.label.includes(`level ${n}`));
    const rows = Math.max(own.length + 1, [8, 13, 13, 13, 13, 9, 9, 9, 7, 7][n]! - 3);
    return (
      <Box key={n} style={{ padding: '1mm 1.6mm' }}>
        <div style={{ ...row(2), alignItems: 'center', borderBottom: '0.35mm solid var(--ui-accent)', paddingBottom: '0.7mm' }}>
          <span className="o-round nums" style={{ width: '6mm', height: '6mm', fontSize: '9pt' }}>{n}</span>
          <span className="o-label" style={{ flex: 1 }}>{n === 0 ? 'Cantrips' : 'Slots'}</span>
          {vital && <Marks desk={desk} vital={vital} size={2.8} />}
        </div>
        <ul style={{ fontSize: '7.6pt' }}>
          {Array.from({ length: rows }, (_, i) => (
            <li key={own[i]?.id ?? i} style={{ borderBottom: '0.15mm solid var(--ui-line)', height: '4.1mm', display: 'flex', alignItems: 'center', gap: '1.2mm', whiteSpace: 'nowrap', overflow: 'hidden' }}>
              {n > 0 && <span className="chip" data-on={own[i] ? '' : undefined} style={{ width: '1.9mm', height: '1.9mm' }} />}
              {own[i] && <OptionWord desk={desk} collection="spells" option={own[i]} />}
            </li>
          ))}
        </ul>
      </Box>
    );
  };
  return (
    <div style={{ ...col(3), flex: 1 }}>
      <header style={grid('70mm 1fr 1fr 1fr', 2.5)}>
        <Box strong style={{ alignContent: 'center' }}>
          <Line label="Spellcasting class" value={className} big />
        </Box>
        <Box foot label="Spellcasting ability" style={{ textAlign: 'center' }}>
          <span className="o-num" style={{ fontSize: '12pt' }}>{statOf(sheet, 'spell-dc')?.detail?.replace(/^With (your )?|\.$/g, '')}</span>
        </Box>
        <Stat desk={desk} id="spell-dc" label="Spell save DC" />
        <Stat desk={desk} id="spell-attack" label="Spell attack bonus" />
      </header>
      <div style={{ ...grid('1fr 1fr 1fr', 3), flex: 1 }}>
        {[[0, 1, 2], [3, 4, 5], [6, 7, 8, 9]].map((levels) => (
          <div key={levels[0]} style={col(2.4)}>
            {levels.map(level)}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- Daggerheart */

const DaggerheartFront: SheetPage = ({ desk }) => {
  const { sheet, character, ruleset } = desk;
  const v = (id: string) => vitalOf(sheet, id);
  const major = statOf(sheet, 'major')?.value;
  const severe = statOf(sheet, 'severe')?.value;
  const className = chosen(ruleset, character, 'class');
  const armor = chosen(ruleset, character, 'armor');
  const { cls, kind, other } = split(desk);
  return (
    <div style={{ ...col(2.4), flex: 1 }}>
      <header style={{ ...grid('52mm 1fr 15mm', 2.4) }}>
        <div className="o-banner">
          <p className="font-display" style={{ fontSize: className.length > 12 ? '15pt' : '21pt', lineHeight: 1 }}>{className || 'Class'}</p>
          <p style={{ fontSize: '8pt', textTransform: 'capitalize' }}>{profs(desk, /domain/i).flatMap((one) => one.values).join(' and ')}</p>
        </div>
        <div style={grid('1.5fr 0.7fr 1.2fr', 1.6)}>
          <Line label="Name" value={character.name} big style={{ gridColumn: 'span 2' }} />
          <Line label="Pronouns" value={character.pronouns ?? ''} style={{ alignSelf: 'end' }} />
          <Line label="Heritage" value={chosen(ruleset, character, 'community', 'ancestry', 'ancestry-2')} style={{ gridColumn: 'span 2' }} />
          <Line label="Subclass" value={chosen(ruleset, character, 'subclass')} />
        </div>
        <Box foot label="Level" style={{ textAlign: 'center', alignContent: 'center' }}>
          <span className="nums o-num" style={{ fontSize: '21pt' }}>{sheet.level}</span>
        </Box>
      </header>
      <div style={{ ...grid('19mm 26mm 1fr', 2.4) }}>
        <Stat desk={desk} id="evasion" big shield />
        <Box foot label="Armor" className="o-shield" style={{ textAlign: 'center' }}>
          <span className="nums o-num" style={{ fontSize: '18pt' }}>{statOf(sheet, 'armor')?.value}</span>
          {v('armor') && <Marks desk={desk} vital={v('armor')!} size={2.9} />}
        </Box>
        <div style={grid('repeat(6, 1fr)', 1.6)}>
          {sheet.traits.map((trait) => (
            <Box key={trait.id} label={trait.label} strong style={{ textAlign: 'center' }} className="o-point">
              <Throw desk={desk} roll={trait.roll} label={trait.label} className="nums o-num" style={{ fontSize: '19pt' }}>
                {shownValue(trait)}
              </Throw>
            </Box>
          ))}
        </div>
      </div>
      <div style={{ ...grid('1fr 1.18fr', 3), flex: 1 }}>
        <div style={col(2.2)}>
          <Box label="Damage and health" strong>
            <div style={{ ...row(0), alignItems: 'center', margin: '0.6mm 0 2mm', textAlign: 'center', fontSize: '7.4pt' }}>
              <span className="o-flag" style={{ flex: 1 }}>Minor<br />one box</span>
              <strong className="o-round nums" style={{ fontSize: '11pt', width: '10mm', height: '8mm' }}>{major}</strong>
              <span className="o-flag" style={{ flex: 1 }}>Major<br />two boxes</span>
              <strong className="o-round nums" style={{ fontSize: '11pt', width: '10mm', height: '8mm' }}>{severe}</strong>
              <span className="o-flag" style={{ flex: 1 }}>Severe<br />three boxes</span>
            </div>
            {(['hp', 'stress'] as const).map((id) => {
              const vital = v(id);
              return (
                vital && (
                  <div key={id} style={{ ...row(2), alignItems: 'center', paddingBottom: '1.2mm' }}>
                    <strong style={{ width: '13mm' }}>{id === 'hp' ? 'HP' : 'Stress'}</strong>
                    <Marks desk={desk} vital={vital} size={4.4} square />
                  </div>
                )
              );
            })}
          </Box>
          <Box label="Hope" strong>
            <div style={{ textAlign: 'center', padding: '1mm 0' }}>{v('hope') && <Marks desk={desk} vital={v('hope')!} size={6} diamond />}</div>
          </Box>
          <Box label={sheet.skillsLabel ?? 'Experience'}>
            <ul style={{ fontSize: '9pt', display: 'grid', gap: '1mm' }}>
              {[...sheet.skills, ...Array.from({ length: Math.max(0, 5 - sheet.skills.length) }, () => null)].map((skill, i) => (
                <li key={skill?.id ?? i} style={{ ...row(2), borderBottom: '0.2mm solid var(--ui-line-strong)', minHeight: '4.8mm', alignItems: 'end' }}>
                  <span style={{ flex: 1 }}>{skill?.label}</span>
                  {skill && (
                    <Throw desk={desk} roll={skill.roll} className="nums" style={{ fontWeight: 700 }}>
                      {shownValue(skill)}
                    </Throw>
                  )}
                </li>
              ))}
            </ul>
          </Box>
          <Box label="Gold">
            <Coins desk={desk} kinds={[{ id: 'handfuls', label: 'Handfuls' }, { id: 'bags', label: 'Bags' }, { id: 'chests', label: 'Chest' }]} />
          </Box>
          <Box label="Class feature" style={grow()}>
            <FeatureList desk={desk} features={cls.length ? cls : other} />
          </Box>
        </div>
        <div style={col(2.2)}>
          <Box label="Active weapons" strong>
            <p style={{ ...row(1.4), alignItems: 'center', fontSize: '7.6pt', paddingBottom: '1mm' }}>
              Proficiency
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className="chip" data-on={i < Number(statOf(sheet, 'proficiency')?.value ?? 1) ? '' : undefined} style={{ width: '3mm', height: '3mm' }} />
              ))}
            </p>
            <Weapons desk={desk} heads={['Name, range', 'Trait', 'Damage dice and type', 'Feature']} rows={3} range />
          </Box>
          <Box label="Active armor">
            <div style={grid('1.6fr 1fr 0.7fr', 1.6)}>
              <Line label="Name" value={armor} />
              <Line label="Thresholds" value={[major, severe].filter(Boolean).join(' / ')} />
              <Line label="Score" value={statOf(sheet, 'armor')?.value} />
            </div>
          </Box>
          <Box label="Inventory" style={grow(1)}>
            <ThingList desk={desk} columns={2} />
          </Box>
          <Box label="Heritage and more" style={grow(1)}>
            <FeatureList desk={desk} features={cls.length ? [...kind, ...other] : kind} />
          </Box>
          <Box label="Domain cards">
            <div style={{ fontSize: '8pt', minHeight: '6mm' }}>
              {sheet.powers.flatMap((group) =>
                optionsIn(ruleset, group.collection, group.ids).map((option, i) => (
                  <span key={option.id}>
                    {i > 0 && ', '}
                    <OptionWord desk={desk} collection={group.collection} option={option} />
                  </span>
                )),
              )}
            </div>
          </Box>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------- Dungeon World */

const DungeonWorldFront: SheetPage = ({ desk }) => {
  const { sheet, character, ruleset } = desk;
  const hp = vitalOf(sheet, 'hp');
  const xp = vitalOf(sheet, 'xp');
  const named = (name: string) => sheet.features.filter((one) => name && one.name.toLowerCase() === name.toLowerCase());
  const race = chosen(ruleset, character, 'race');
  const side = chosen(ruleset, character, 'alignment');
  const bonds = sheet.features.filter((one) => /^bonds?$/i.test(one.name));
  const moves = sheet.features.filter((one) => !bonds.includes(one) && !named(race).includes(one) && !named(side).includes(one));
  const basic = sheet.skills.filter((one) => !one.group);
  return (
    <div style={{ ...col(2.6), flex: 1 }}>
      <header style={grid('1fr 1fr 16mm', 3)}>
        <div>
          <p className="font-display" style={{ fontSize: '30pt', lineHeight: 0.95, color: 'var(--ui-accent-text)' }}>The {chosen(ruleset, character, 'class') || 'Adventurer'}</p>
          <Line label="Name" value={character.name} />
        </div>
        <Box label="Look" style={grow()}>
          <Written text={answer(character, 'look', 'appearance')} watch="look" />
        </Box>
        <Box foot label="Level" style={{ textAlign: 'center' }}>
          <span className="nums o-num" style={{ fontSize: '19pt' }}>{sheet.level}</span>
        </Box>
      </header>
      <div style={grid('repeat(6, 1fr)', 1.8)}>
        {sheet.traits.map((trait) => (
          <Box key={trait.id} label={trait.label} strong style={{ textAlign: 'center' }}>
            <span style={{ ...row(1), justifyContent: 'center', alignItems: 'baseline' }}>
              <span className="nums o-num" style={{ fontSize: '19pt', width: 'auto' }}>{trait.score}</span>
              <Throw desk={desk} roll={trait.roll} label={trait.label} className="nums" style={{ fontSize: '11pt', fontWeight: 700 }}>
                {shownValue(trait)}
              </Throw>
            </span>
            <span style={{ ...row(0.8), justifyContent: 'center', alignItems: 'center', fontSize: '6.6pt' }}>
              <span className="square" /> {{ str: 'Weak', dex: 'Shaky', con: 'Sick', int: 'Stunned', wis: 'Confused', cha: 'Scarred' }[trait.id]} −1
            </span>
          </Box>
        ))}
      </div>
      <div style={{ ...grid('1fr 1.5fr', 3), flex: 1 }}>
        <div style={col(2.2)}>
          <div style={grid('1fr 1fr 1.4fr', 1.8)}>
            <Stat desk={desk} id="damage" big />
            <Stat desk={desk} id="armor" big />
            <Box foot label={`HP, max ${hp?.max ?? ''}`} style={{ textAlign: 'center' }}>
              {hp && <Amount desk={desk} vital={hp} style={{ fontSize: '19pt' }} />}
            </Box>
          </div>
          <Box label="XP">{xp && <Marks desk={desk} vital={xp} square size={4} />}</Box>
          <Box label="Race">
            <p style={{ minHeight: '5mm', fontSize: '8pt' }}><strong>{race}</strong> {named(race)[0]?.text}</p>
          </Box>
          <Box label="Alignment">
            <p style={{ minHeight: '7mm', fontSize: '8pt' }}><strong>{side}</strong> {named(side)[0]?.text}</p>
          </Box>
          <Box label="Bonds" style={grow(1)}>
            <Written lines text={bonds.map((one) => one.text).join('\n')} watch="bonds" />
          </Box>
          <Box label={`Gear, load ${statOf(sheet, 'load')?.value ?? ''}`} style={grow(1.2)}>
            <ThingList desk={desk} />
          </Box>
          <Box label="Coins">
            <Coins desk={desk} kinds={[{ id: 'coins', label: `Found since, on top of ${statOf(sheet, 'coins')?.value ?? 0}` }]} />
          </Box>
        </div>
        <div style={col(2.2)}>
          <Box label="Weapons">
            <Weapons desk={desk} heads={['Name', 'Roll', 'Damage', 'Tags']} rows={2} />
          </Box>
          <Box label="Basic moves">
            <ul style={{ columns: 2, fontSize: '8pt' }}>
              {basic.map((skill) => (
                <Skill plain key={skill.id} desk={desk} skill={skill} />
              ))}
            </ul>
          </Box>
          <Box label="Starting and advanced moves" style={grow(1)}>
            <FeatureList desk={desk} features={moves} columns={2} />
          </Box>
        </div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------------- Cairn */

const CairnFront: SheetPage = ({ desk }) => {
  const { sheet, character, ruleset } = desk;
  const all = carried(desk);
  const isSmall = (item: (typeof all)[number]) => /petty|small/i.test(item.note ?? '');
  // Bulky things fill two slots, small ones none.
  const things = all.filter((item) => !isSmall(item)).flatMap((item) => (/bulky/i.test(item.note ?? '') ? [item, item] : [item]));
  const small = all.filter(isSmall);
  const fatigue = vitalOf(sheet, 'fatigue');
  const looks = ['physique', 'skin', 'hair', 'face', 'speech', 'clothing', 'virtue', 'vice', 'reputation', 'misfortune'];
  return (
    <div style={{ ...col(3), flex: 1 }}>
      <header style={grid('1.4fr 1fr 18mm', 3)}>
        <Line label="Name" value={character.name} big />
        <Line label="Background" value={chosen(ruleset, character, 'background')} style={{ alignSelf: 'end' }} />
        <Line label="Age" value={String(character.choices.age ?? '')} style={{ alignSelf: 'end' }} />
      </header>
      <div style={{ ...grid('58mm 1fr', 4), flex: 1 }}>
        <div style={col(2.4)}>
          {[...sheet.traits.map((trait) => ({ trait, vital: vitalOf(sheet, trait.id) }))].map(({ trait, vital }) => (
            <Box key={trait.id} strong style={{ ...grid('17mm 1fr 1fr', 1.6), alignItems: 'center' }}>
              <strong style={{ fontSize: '15pt' }} className="font-display">{trait.short || trait.id.toUpperCase()}</strong>
              <Box foot label="Current" style={{ textAlign: 'center', padding: '0.4mm' }}>{vital && <Amount desk={desk} vital={vital} style={{ fontSize: '15pt' }} />}</Box>
              <Box foot label="Max, to save" style={{ textAlign: 'center', padding: '0.4mm' }}>
                <Throw desk={desk} roll={trait.roll} label={trait.label} className="nums o-num" style={{ fontSize: '15pt' }}>
                  {trait.score}
                </Throw>
              </Box>
            </Box>
          ))}
          <Box strong style={{ ...grid('17mm 1fr 1fr', 1.6), alignItems: 'center' }}>
            <strong style={{ fontSize: '15pt' }} className="font-display">HP</strong>
            <Box foot label="Current" style={{ textAlign: 'center', padding: '0.4mm' }}>{vitalOf(sheet, 'hp') && <Amount desk={desk} vital={vitalOf(sheet, 'hp')!} style={{ fontSize: '15pt' }} />}</Box>
            <Box foot label="Max" style={{ textAlign: 'center', padding: '0.4mm' }}>
              <span className="nums o-num" style={{ fontSize: '15pt' }}>{vitalOf(sheet, 'hp')?.max}</span>
            </Box>
          </Box>
          <div style={grid('1fr 1fr', 2)}>
            <Stat desk={desk} id="armor" shield big />
            <Stat desk={desk} id="gold" big />
          </div>
          <Box label="Weapons">
            <Weapons desk={desk} heads={['Name', '', 'Damage']} rows={3} />
          </Box>
          <Box label="Traits">
            <dl style={{ fontSize: '8pt', display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.4mm 2mm' }}>
              {looks.map((id) => {
                const value = chosen(ruleset, character, id);
                return value ? (
                  <div key={id} style={{ display: 'contents' }}>
                    <dt style={{ color: 'var(--ui-soft)', textTransform: 'capitalize' }}>{id}</dt>
                    <dd>{value}</dd>
                  </div>
                ) : null;
              })}
            </dl>
          </Box>
          <Box label="Bonds and omens" style={grow()}>
            <div className="o-lines" />
          </Box>
        </div>
        <div style={col(2.4)}>
          <Box label={`Inventory, ${statOf(sheet, 'slots')?.value ?? '10'} slots`} strong>
            <ol style={{ ...grid('1fr 1fr', 1.6), fontSize: '8.6pt' }}>
              {Array.from({ length: Math.max(10, things.length) }, (_, i) => (
                <li key={i} className="o-box" style={{ height: '10.5mm', overflow: 'hidden', ...row(1.6), alignItems: 'center' }}>
                  <span className="nums" style={{ color: 'var(--ui-faint)', fontSize: '7pt' }}>{i + 1}</span>
                  <span style={{ lineHeight: 1.1 }}>
                    {things[i]?.name}
                    {(things[i]?.quantity ?? 0) > 1 && ` × ${things[i]!.quantity}`}
                    {things[i]?.note && <span style={{ color: 'var(--ui-soft)', fontSize: '7pt' }}> {things[i].note}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {small.length > 0 && (
              <p style={{ fontSize: '8.4pt', paddingTop: '1.4mm' }}>
                <strong>Small things:</strong> {small.map((item) => item.name).join(', ')}
              </p>
            )}
            {fatigue && (
              <div style={{ ...row(2), alignItems: 'center', paddingTop: '1.6mm' }}>
                <strong>Fatigue</strong>
                <Marks desk={desk} vital={fatigue} square size={3.6} />
              </div>
            )}
          </Box>
          <Box label="Abilities, scars and spellbooks" style={grow(1)}>
            <FeatureList desk={desk} features={sheet.features} />
          </Box>
          <Box label="Notes" style={grow(1)}>
            <Written text={[answer(character, 'bond', 'omen', 'scars', 'things'), character.sheet.notes].filter(Boolean).join('\n')} watch="notes" />
          </Box>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------- Basic Fantasy */

const BasicFantasyFront: SheetPage = ({ desk }) => {
  const { sheet, character, ruleset } = desk;
  const hp = vitalOf(sheet, 'hp');
  const saves = sheet.skills.filter((one) => one.group);
  const other = sheet.skills.filter((one) => !one.group);
  return (
    <div style={{ ...col(2.8), flex: 1 }}>
      <header style={grid('1.6fr 1fr 1fr 0.6fr', 2.4)}>
        <Line label="Character name" value={character.name} big style={{ gridColumn: 'span 2' }} />
        <Line label="Player" value={character.playerName ?? ''} big style={{ gridColumn: 'span 2' }} />
        <Line label="Race" value={chosen(ruleset, character, 'race')} />
        <Line label="Class" value={chosen(ruleset, character, 'class')} />
        <Line label="Experience for the next level" value={statOf(sheet, 'xp')?.value} />
        <Line label="Level" value={String(sheet.level)} />
      </header>
      <div style={{ ...grid('60mm 1fr', 3.4), flex: 1 }}>
        <div style={col(2.4)}>
          <Box label="Abilities" strong>
            <table className="o-table">
              <thead>
                <tr>
                  <th>Ability</th>
                  <th>Score</th>
                  <th>Bonus</th>
                </tr>
              </thead>
              <tbody>
                {sheet.traits.map((trait) => (
                  <tr key={trait.id} style={{ fontSize: '10pt' }}>
                    <td style={{ fontWeight: 600 }}>{trait.label}</td>
                    <td className="nums">{trait.score}</td>
                    <td className="nums">
                      <Throw desk={desk} roll={trait.roll} label={trait.label} style={{ fontWeight: 700 }}>
                        {shownValue(trait)}
                      </Throw>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Box>
          <Box label="Saving throws" strong>
            <ul style={{ fontSize: '8.4pt', display: 'grid', gap: '1mm' }}>
              {saves.map((skill) => (
                <li key={skill.id} style={{ ...row(2), borderBottom: '0.15mm solid var(--ui-line)' }}>
                  <span style={{ flex: 1 }}>{skillName(skill)}</span>
                  <Throw desk={desk} roll={skill.roll} label={skill.label} className="nums" style={{ fontWeight: 700 }}>
                    {skill.roll.target?.value ?? shownValue(skill)}
                  </Throw>
                </li>
              ))}
            </ul>
          </Box>
          <Box label={sheet.skillsLabel ?? 'Skills'}>
            <ul style={{ fontSize: '8pt', display: 'grid', gap: '0.7mm' }}>
              {other.map((skill) => (
                <Skill key={skill.id} desk={desk} skill={skill} />
              ))}
            </ul>
          </Box>
          <Box label="Money">
            <Coins desk={desk} kinds={COINS_5E} />
            <p style={{ fontSize: '7.4pt', paddingTop: '0.8mm' }}>Gold from the start: {statOf(sheet, 'gold')?.value ?? 0}</p>
          </Box>
          <Box label="Languages and training" style={{ flex: 1 }}>
            <ProfList list={profs(desk)} />
          </Box>
        </div>
        <div style={col(2.4)}>
          <div style={grid('1fr 1.3fr 1fr 1fr 1fr', 2)}>
            <Stat desk={desk} id="ac" label="Armor Class" big shield />
            <Box foot label={`Hit points, max ${hp?.max ?? ''}`} style={{ textAlign: 'center' }}>
              {hp && <Amount desk={desk} vital={hp} style={{ fontSize: '20pt' }} />}
            </Box>
            <Stat desk={desk} id="attack" big />
            <Stat desk={desk} id="initiative" big />
            <Stat desk={desk} id="speed" label="Movement" />
          </div>
          <Box label="Weapons" strong>
            <Weapons desk={desk} heads={['Weapon', 'Attack', 'Damage', 'Range and notes']} rows={5} />
          </Box>
          <Box label="Special abilities" style={grow(1.3)}>
            <FeatureList desk={desk} features={sheet.features} columns={2} />
          </Box>
          <div style={{ ...grid('1fr 1fr', 2.4), flex: 1.2 }}>
            <Box label={`Equipment, ${statOf(sheet, 'load')?.value ?? ''}`} style={grow()}>
              <ThingList desk={desk} />
            </Box>
            <Box label="Spells and notes" style={grow()}>
              <SpellNames desk={desk} />
              <Written text={character.sheet.notes} watch="notes" />
            </Box>
          </div>
        </div>
      </div>
    </div>
  );
};

function SpellNames({ desk }: { desk: Desk }) {
  const list = desk.sheet.powers.flatMap((group) => optionsIn(desk.ruleset, group.collection, group.ids).map((option) => ({ option, group })));
  if (!list.length) return null;
  return (
    <div style={{ fontSize: '8pt', paddingBottom: '1mm' }}>
      {list.slice(0, 40).map(({ option, group }, i) => (
        <span key={option.id}>
          {i > 0 && ', '}
          <OptionWord desk={desk} collection={group.collection} option={option} />
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------- the list */

export interface Official {
  /** What it is modelled on, in words for people. */
  after: string;
  pages(desk: Desk): SheetPage[];
}

const casts = (desk: Desk) => spellsOf(desk).length > 0;

export const OFFICIAL: Partial<Record<string, Official>> = {
  'dnd5e-2024': { after: 'the two-page sheet of 2024', pages: () => [Front2024, Back2024] },
  'dnd5e-2014': { after: 'the three-page sheet of 2014', pages: (desk) => [Front2014, Story2014, ...(casts(desk) ? [Spells2014] : [])] },
  daggerheart: { after: 'the class sheets of the publisher', pages: () => [DaggerheartFront] },
  'dungeon-world': { after: 'the playbooks of the game', pages: () => [DungeonWorldFront] },
  cairn: { after: 'the sheet of the game, with ten slots', pages: () => [CairnFront] },
  'basic-fantasy': { after: 'the record sheet of the game', pages: () => [BasicFantasyFront] },
};

export function OfficialPages({ desk, game, size }: { desk: Desk; game: GameMeta; size: PaperSize }) {
  const pages = OFFICIAL[game.id]?.pages(desk) ?? [];
  return pages.map((One, i) => (
    <Page
      key={i}
      size={size}
      className="o-sheet"
      foot={
        <>
          <span>
            {desk.character.name}, {game.name}
          </span>
          <span>{booksOf(desk) && `From ${booksOf(desk)}`}</span>
          <span>{pages.length > 1 ? `Page ${i + 1} of ${pages.length}` : 'For private play'}</span>
        </>
      }
    >
      <One desk={desk} />
    </Page>
  ));
}
