import type { ReactNode } from 'react';
import { useAssetUrl } from '@/core/storage';
import type { GameMeta } from '@/rules/types';
import { Markdown } from '@/ui';
import { keyFacts } from '../creator/facets';
import { identityOf, shownValue } from '../model';
import { optionsOf, type Paper, textOf } from './content';
import { sourceLine, sourceOf } from '../Source';
import type { Piece } from './flow';
import { pieces } from './paginate';

export interface PaperSize {
  id: string;
  label: string;
  css: string;
  width: number;
  height: number;
}
export const PAPER: PaperSize[] = [
  { id: 'a4', label: 'A4', css: 'A4', width: 210, height: 297 },
  { id: 'letter', label: 'US Letter', css: 'letter', width: 215.9, height: 279.4 },
];

export const MARGIN = 10;
/** Room for the foot line under the columns. */
export const FOOT = 3;
export const HEAD = 78;
export const GAP = 7;
export const columnWidth = (size: PaperSize) => (size.width - MARGIN * 2 - GAP) / 2;

export interface Pictures {
  body?: string;
  front?: string;
  back?: string;
}

export function Page({ size, foot, children, className }: { size: PaperSize; foot?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`paper sheet-page ${className ?? ''}`} style={{ width: `${size.width}mm`, height: `${size.height}mm` }}>
      {children}
      {foot && <footer>{foot}</footer>}
    </section>
  );
}

const frame = (color: string) => `radial-gradient(circle at 50% 30%, color-mix(in oklab, ${color} 30%, #fff), color-mix(in oklab, ${color} 62%, #fff) 85%)`;

/** The first page: who it is, and every number that is needed in play. */
export function FrontPage({ paper, game, size, pictures, left, right }: { paper: Paper; game: GameMeta; size: PaperSize; pictures: Pictures; left: Piece[]; right: Piece[] }) {
  const { character, sheet } = paper;
  const traits = sheet.traits.length;
  const across = traits > 6 ? Math.ceil(traits / 2) : traits;
  const { people, role } = identityOf(paper.ruleset, character.choices);
  return (
    <Page size={size} foot={<Foot name={character.name} game={game} />}>
      <header style={{ display: 'flex', gap: '6mm', height: `${HEAD}mm`, paddingBottom: '5mm', boxSizing: 'border-box' }}>
        <div className="plaque" style={{ width: '54mm', flexShrink: 0, overflow: 'hidden', background: frame(character.color), display: 'grid', placeItems: 'end center' }}>
          {pictures.body && <img src={pictures.body} alt="" style={{ width: '100%', height: '73mm', objectFit: 'contain', objectPosition: 'bottom' }} />}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <h1 className="font-display" style={{ fontSize: character.name.length > 22 ? '25pt' : '34pt', lineHeight: 0.95, color: 'var(--ui-accent-text)' }}>
            {character.name}
          </h1>
          <p style={{ fontSize: '11pt', marginTop: '1.2mm' }}>
            {sheet.headline}
            {character.pronouns && `, ${character.pronouns}`}
          </p>
          <p style={{ color: 'var(--ui-soft)' }}>
            {game.name}
            {character.playerName ? `. Played by ${character.playerName}` : '. Played by'}
            {!character.playerName && <span style={{ display: 'inline-block', width: '38mm', borderBottom: '0.25mm solid var(--ui-line-strong)', marginLeft: '1.5mm' }} />}
          </p>
          <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: '2.4mm 0', fontSize: '8.4pt', color: 'var(--ui-soft)', display: 'grid', alignContent: 'start', gap: '0.8mm' }}>
            {[role, people].map(
              (one) =>
                one && (
                  <p key={one.id}>
                    <strong style={{ color: 'var(--ui-ink)' }}>{one.name}.</strong> {one.summary}
                  </p>
                ),
            )}
          </div>
          {sheet.stats.length > 0 && (
            <dl style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(sheet.stats.length, 6)}, 1fr)`, gap: '2mm', marginBottom: '2.6mm' }}>
              {sheet.stats.slice(0, 12).map((stat) => (
                <div key={stat.id} style={{ display: 'flex', flexDirection: 'column-reverse', justifyContent: 'flex-end', background: 'var(--ui-raised)', borderRadius: '1.6mm', padding: '1mm 1.2mm', textAlign: 'center', minWidth: 0 }}>
                  <dt style={{ fontSize: '7.2pt', lineHeight: 1.1, color: 'var(--ui-soft)' }}>{stat.label}</dt>
                  <dd className="nums" style={{ fontSize: stat.value.length > 7 ? '8.5pt' : '14pt', fontWeight: 700, lineHeight: 1.15 }}>
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {traits > 0 && (
            <ul style={{ display: 'grid', gridTemplateColumns: `repeat(${across}, 1fr)`, gap: '2mm' }}>
              {sheet.traits.map((trait) => (
                <li key={trait.id} className="box" style={{ borderColor: 'var(--ui-accent)', borderWidth: '0.5mm', textAlign: 'center', padding: traits > 6 ? '0.6mm 0' : '1.6mm 0' }}>
                  <p className="nums" style={{ fontSize: traits > 6 ? '15pt' : '21pt', fontWeight: 700, lineHeight: 1 }}>
                    {shownValue(trait)}
                  </p>
                  <p style={{ fontSize: '8pt', lineHeight: 1.15 }}>{trait.label}</p>
                  {trait.score !== undefined && trait.shown === undefined && <p style={{ fontSize: '7.4pt', color: 'var(--ui-soft)', lineHeight: 1.1 }}>{trait.score}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </header>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${GAP}mm`, marginBottom: `${FOOT}mm` }}>
        <Column pieces={left} />
        <Column pieces={right} lines />
      </div>
    </Page>
  );
}

const Foot = ({ name, game, note }: { name: string; game: GameMeta; note?: string }) => (
  <>
    <span>
      {name}, {game.name}
    </span>
    <span>{note ?? 'For private play'}</span>
  </>
);

function Column({ pieces, lines }: { pieces: Piece[]; lines?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {pieces.map((piece) => (
        <div key={piece.key} style={{ display: 'flow-root' }}>
          {piece.node}
        </div>
      ))}
      {lines && <div className="lines" style={{ flex: 1, minHeight: 0, marginTop: '1mm' }} />}
    </div>
  );
}

/** A page of text in two columns. What stays empty gets lines to write on. */
export function TextPage({ columns, size, paper, game }: { columns: Piece[][]; size: PaperSize; paper: Paper; game: GameMeta }) {
  return (
    <Page size={size} foot={<Foot name={paper.character.name} game={game} />}>
      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: `${GAP}mm`, marginBottom: `${FOOT}mm` }}>
        <Column pieces={columns[0] ?? []} lines />
        <Column pieces={columns[1] ?? []} lines />
      </div>
    </Page>
  );
}

/* ------------------------------------------------------------------ cards */

const CARD = { width: 63, height: 88 };
export const CARD_TEXT = { width: 55, height: 63 };

export interface CardData {
  /** The same spell in two lists is one card. */
  id: string;
  key: string;
  title: string;
  facts: string;
  group: string;
  source: string;
  text: string;
}

export const cardsOf = (paper: Paper): CardData[] =>
  paper.sheet.powers.flatMap((group) =>
    optionsOf(paper.ruleset, group).map((option) => ({
      key: `${group.label}-${option.id}`,
      title: option.name,
      facts: keyFacts(paper.ruleset, group.collection, option, 4).join(' · '),
      group: group.label,
      source: sourceLine(sourceOf(paper.ruleset, group.collection, option)),
      text: textOf(option),
      id: `${group.collection}-${option.id}`,
    })),
  ).filter((card, i, all) => all.findIndex((one) => one.id === card.id) === i);

/** The text of all cards in pieces, so that a long spell can go on on a second card. */
export const cardPieces = (cards: readonly CardData[]): Piece[] =>
  cards.flatMap((card) =>
    pieces(card.text).map((text, i) => ({
      key: `card-${card.key}-${i}`,
      node: (
        <div style={{ fontSize: '7.2pt', lineHeight: 1.3, paddingBottom: '1.1mm' }}>
          <Markdown className="!gap-1">{text}</Markdown>
        </div>
      ),
    })),
  );

export interface CardFace {
  key: string;
  card: CardData;
  pieces: Piece[];
  part: number;
  of: number;
}

export function CardPages({ faces, size, paper, game }: { faces: CardFace[]; size: PaperSize; paper: Paper; game: GameMeta }) {
  const pages = Array.from({ length: Math.ceil(faces.length / 9) }, (_, i) => faces.slice(i * 9, i * 9 + 9));
  const { character } = paper;
  return pages.map((page, i) => (
    <Page key={i} size={size} foot={<Foot name={character.name} game={game} note="Cut along the lines. The cards fit into sleeves for playing cards." />}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(3, ${CARD.width}mm)`, gridAutoRows: `${CARD.height}mm`, justifyContent: 'center', margin: '-4mm 0 0' }}>
        {page.map((face) => (
          <article key={face.key} className="cut" style={{ display: 'flex', flexDirection: 'column', padding: '3.4mm 4mm 3mm', overflow: 'hidden' }}>
            <header style={{ borderBottom: `0.6mm solid ${character.color}`, paddingBottom: '1mm', marginBottom: '1.4mm' }}>
              <h3 style={{ fontSize: face.card.title.length > 24 ? '9pt' : '10.6pt', lineHeight: 1.05 }}>{face.card.title}</h3>
              <p style={{ fontSize: '6.8pt', lineHeight: 1.2, color: 'var(--ui-soft)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{face.card.facts || face.card.group}</p>
            </header>
            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
              {face.pieces.map((piece) => (
                <div key={piece.key} style={{ display: 'flow-root' }}>
                  {piece.node}
                </div>
              ))}
            </div>
            <p style={{ display: 'flex', justifyContent: 'space-between', fontSize: '6.2pt', lineHeight: 1, color: 'var(--ui-faint)' }}>
              <span>{face.card.source}</span>
              <span>{face.of > 1 ? `${face.part} of ${face.of}` : face.card.group}</span>
            </p>
          </article>
        ))}
      </div>
    </Page>
  ));
}

/* ----------------------------------------------------------- paper figures */

function Strip({ width, pictures, color, name }: { width: number; pictures: Pictures; color: string; name: string }) {
  const tall = width * 1.55;
  const flap = width * 0.42;
  const side = (picture: string | undefined, upsideDown: boolean) => (
    <div style={{ height: `${tall}mm`, transform: upsideDown ? 'rotate(180deg)' : undefined, background: `linear-gradient(to bottom, #fff 30%, color-mix(in oklab, ${color} 34%, #fff))`, display: 'grid', placeItems: 'end center', overflow: 'hidden' }}>
      {picture && <img src={picture} alt="" style={{ height: '100%', width: '100%', objectFit: 'contain', objectPosition: 'bottom' }} />}
    </div>
  );
  const base = (upsideDown: boolean) => (
    <div style={{ height: `${flap}mm`, transform: upsideDown ? 'rotate(180deg)' : undefined, background: color, display: 'grid', placeItems: 'center', color: '#fff', textShadow: '0 0 0.6mm #0009', fontSize: `${Math.max(5, width * 0.16)}pt`, fontWeight: 700, lineHeight: 1, textAlign: 'center', padding: '0 1mm', overflow: 'hidden' }}>{name}</div>
  );
  return (
    <div className="cut" style={{ width: `${width}mm`, flexShrink: 0 }}>
      {base(true)}
      <div className="fold">{side(pictures.back, true)}</div>
      <div className="fold">{side(pictures.front, false)}</div>
      <div className="fold">{base(false)}</div>
    </div>
  );
}

/** A figure to fold for the map, a larger one for the table, and a name card that stands in front of the player. */
export function FigurePage({ paper, game, size, pictures }: { paper: Paper; game: GameMeta; size: PaperSize; pictures: Pictures }) {
  const { character, sheet, ruleset } = paper;
  const portrait = useAssetUrl(character.portrait);
  const wide = size.width - MARGIN * 2 - 46 - 8;
  const half = 58;
  const reminders = ruleset.play.turnStart?.slice(0, 2) ?? [];
  const actions = ruleset.play.actions.slice(0, reminders.length ? 5 : 6);
  const words = [...reminders, ...actions.map((action) => action.name + action.summary)].join('').length;
  const type = words < 330 ? '9.4pt' : words < 520 ? '8.4pt' : '7.4pt';
  return (
    <Page size={size} foot={<Foot name={character.name} game={game} note="Thick paper works best" />}>
      <div style={{ display: 'flex', gap: '8mm', alignItems: 'flex-start' }}>
        <Strip width={46} pictures={pictures} color={character.color} name={character.name} />
        <div style={{ width: `${wide}mm`, display: 'grid', gap: '7mm' }}>
          <div className="cut">
            <div style={{ height: `${half}mm`, transform: 'rotate(180deg)', padding: '3mm 4mm', boxSizing: 'border-box', overflow: 'hidden' }}>
              <div style={{ display: 'flex', gap: '3mm', borderBottom: `0.6mm solid ${character.color}`, paddingBottom: '1mm', marginBottom: '1.4mm', fontSize: '7.6pt', flexWrap: 'wrap' }}>
                {sheet.stats.slice(0, 6).map((stat) => (
                  <span key={stat.id}>
                    {stat.label} <strong className="nums">{stat.value}</strong>
                  </span>
                ))}
              </div>
              {reminders.map((line) => (
                <p key={line} style={{ fontSize: type, fontWeight: 600 }}>
                  {line}
                </p>
              ))}
              <ul style={{ fontSize: type, lineHeight: 1.3, marginTop: '0.8mm', display: 'grid', gap: '0.5mm' }}>
                {actions.map((action) => (
                  <li key={action.id}>
                    <strong>{action.name}.</strong> {action.summary}
                  </li>
                ))}
              </ul>
            </div>
            <div className="fold" style={{ height: `${half}mm`, display: 'flex', alignItems: 'center', gap: '5mm', padding: '4mm 5mm', boxSizing: 'border-box', background: `linear-gradient(100deg, color-mix(in oklab, ${character.color} 38%, #fff), #fff 70%)` }}>
              {portrait ? <img src={portrait} alt="" className="plaque" style={{ width: '44mm', height: '44mm', objectFit: 'cover', flexShrink: 0 }} /> : <span className="font-display" style={{ fontSize: '90pt', lineHeight: 0.8 }}>{character.name.slice(0, 1)}</span>}
              <div style={{ minWidth: 0 }}>
                <p className="font-display" style={{ fontSize: character.name.length > 14 ? '25pt' : '34pt', lineHeight: 0.92 }}>
                  {character.name}
                </p>
                <p style={{ fontSize: '10.5pt', marginTop: '1.6mm', lineHeight: 1.2 }}>{sheet.headline}</p>
                {character.pronouns && <p style={{ fontSize: '9pt', color: 'var(--ui-soft)' }}>{character.pronouns}</p>}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '7mm' }}>
            <Strip width={24} pictures={pictures} color={character.color} name={character.name} />
            <div>
              <h2 style={{ color: 'var(--ui-accent-text)' }}>How to make them</h2>
              <ol style={{ marginTop: '1.5mm', display: 'grid', gap: '1mm', listStyle: 'decimal', paddingLeft: '4mm' }}>
                <li>Cut along the outer lines.</li>
                <li>Fold on the dashed lines, with the picture on the outside.</li>
                <li>Glue the two pictures back to back. Fold the coloured feet apart and glue them on a coin or on card.</li>
                <li>Fold the name card in the middle. Your name looks at the others, the help looks at you.</li>
              </ol>
              <p style={{ marginTop: '2mm', color: 'var(--ui-soft)' }}>The small figure fits maps with squares of one inch.</p>
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}
