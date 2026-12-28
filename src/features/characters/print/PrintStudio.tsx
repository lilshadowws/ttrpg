import { ArrowLeft, Printer } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router';
import { useAssetUrl, usePref } from '@/core/storage';
import { completeLook, figureSpec } from '@/figures/humanoid';
import type { GameMeta } from '@/rules/types';
import { Button, Checkbox, cx, LinkButton, Notice, Segmented, Spinner, Switch } from '@/ui';
import { isHumanoidSpec } from '../model';
import { useSheet } from '../sheet/state';
import { takePicture } from '../stage/portrait';
import { useBox } from '../useBox';
import { bagPieces, fightPieces, type Paper, textPieces } from './content';
import { Measure, MM, type Piece, useHeights } from './flow';
import { CARD_TEXT, type CardFace, CardPages, cardPieces, cardsOf, columnWidth, FigurePage, FOOT, FrontPage, HEAD, MARGIN, PAPER, type Pictures, TextPage } from './Pages';
import { type Measured, paginate } from './paginate';
import { OFFICIAL, OfficialPages } from '../official/sheets';
import './print.css';
import '../official/official.css';

type Part = 'sheet' | 'text' | 'cards' | 'figure';
const PARTS: { id: Part; label: string; help: string }[] = [
  { id: 'sheet', label: 'The sheet', help: 'Numbers, attacks and things on one page' },
  { id: 'text', label: 'What you can do', help: 'All your abilities, word for word' },
  { id: 'cards', label: 'Cards', help: 'Each power on a playing card' },
  { id: 'figure', label: 'Paper figure and name card', help: 'To cut out and fold' },
];

/** Everything for a real table, as it will come out of the printer. */
export default function PrintStudio({ game }: { game: GameMeta }) {
  const { character, ruleset, sheet } = useSheet();
  const [search] = useSearchParams();
  const only = search.get('pages');
  const [paperId, setPaperId] = usePref('print-paper', navigator.language === 'en-US' || navigator.language === 'en-CA' ? 'letter' : 'a4');
  const [marked, setMarked] = useState(false);
  const [style, setStyle] = usePref<'official' | 'cards'>('sheet-style', 'official');
  const official = style === 'official' ? OFFICIAL[game.id] : undefined;
  const portrait = useAssetUrl(character.portrait);
  const [chosen, setChosen] = useState<Part[]>(only === 'figure' ? ['figure'] : ['sheet', 'text', 'figure']);
  const size = PAPER.find((one) => one.id === paperId) ?? PAPER[0]!;
  const hasCards = sheet.powers.some((group) => group.ids.length > 0);
  const parts = chosen.filter((part) => part !== 'cards' || hasCards);
  const pictures = usePictures(game.id);
  const root = useRef<HTMLDivElement>(null);
  const { width } = useBox(root);
  const wide = width >= 900;

  const paper = useMemo<Paper>(() => ({ character, ruleset, sheet, marked }), [character, ruleset, sheet, marked]);
  const left = useMemo(() => fightPieces(paper), [paper]);
  const right = useMemo(() => bagPieces(paper), [paper]);
  // Without cards the words of the powers stand among the abilities.
  const text = useMemo(() => textPieces(paper, !parts.includes('cards')), [paper, parts.includes('cards')]); // eslint-disable-line react-hooks/exhaustive-deps
  const cards = useMemo(() => cardsOf(paper), [paper]);
  const cardText = useMemo(() => cardPieces(cards), [cards]);
  const all = useMemo(() => [...left, ...right, ...text], [left, right, text]);
  const column = useHeights(all, size.id);
  const small = useHeights(cardText, 'cards');

  const flow = useMemo(() => {
    if (!column.heights) return null;
    const known = column.heights;
    const measured = (list: readonly Piece[]): Measured[] => list.map(({ key, withNext, fresh }) => ({ key, withNext, fresh, height: known[key] ?? 0 }));
    const byKey = new Map(all.map((piece) => [piece.key, piece]));
    const full = (size.height - MARGIN * 2 - FOOT) * MM;
    const first = full - HEAD * MM;
    const on = (list: readonly Piece[]) => {
      const keys = paginate(measured(list), { first, rest: full, columns: 1, gap: 0 })[0]?.[0] ?? [];
      return { page: list.filter((piece) => keys.includes(piece.key)), rest: list.filter((piece) => !keys.includes(piece.key)) };
    };
    const words = parts.includes('text') ? text : [];
    // The first page fills up with abilities where the numbers leave room.
    // The official-style pages have their own boxes for everything else.
    const front = parts.includes('sheet') && !official ? { left: on([...left, ...words]), right: on(right) } : { left: { page: [], rest: words }, right: { page: [], rest: [] } };
    const more = [...front.right.rest, ...front.left.rest];
    const pages = more.length ? paginate(measured(more), { first: full, rest: full, columns: 2, gap: 0 }).map((columns) => columns.map((keys) => keys.map((key) => byKey.get(key)!))) : [];
    return { left: front.left.page, right: front.right.page, pages };
  }, [column.heights, all, left, right, text, size, parts.join(), official]); // eslint-disable-line react-hooks/exhaustive-deps

  const faces = useMemo<CardFace[]>(() => {
    if (!small.heights) return [];
    const known = small.heights;
    return cards.flatMap((card) => {
      const own = cardText.filter((piece) => piece.key.startsWith(`card-${card.key}-`));
      const room = CARD_TEXT.height * MM;
      const split = paginate(own.map(({ key }) => ({ key, height: known[key] ?? 0 })), { first: room, rest: room, columns: 1, gap: 0 });
      return split.map((page, i) => ({ key: `${card.key}-${i}`, card, pieces: own.filter((piece) => page[0]!.includes(piece.key)), part: i + 1, of: split.length }));
    });
  }, [small.heights, cards, cardText]);

  const pages: ReactNode = flow && (
    <>
      {parts.includes('sheet') && official && <OfficialPages desk={{ ...paper, live: false, ...(portrait ? { portrait } : {}), ...(pictures.body ? { body: pictures.body } : {}) }} game={game} size={size} />}
      {parts.includes('sheet') && !official && <FrontPage paper={paper} game={game} size={size} pictures={pictures} left={flow.left} right={flow.right} />}
      {flow.pages.map((columns, i) => (
        <TextPage key={i} columns={columns} size={size} paper={paper} game={game} />
      ))}
      {parts.includes('cards') && <CardPages faces={faces} size={size} paper={paper} game={game} />}
      {parts.includes('figure') && <FigurePage paper={paper} game={game} size={size} pictures={pictures} />}
    </>
  );
  const count = (parts.includes('sheet') ? (official?.pages({ ...paper, live: false }).length ?? 1) : 0) + (flow?.pages.length ?? 0) + (parts.includes('cards') ? Math.ceil(faces.length / 9) : 0) + (parts.includes('figure') ? 1 : 0);
  const painting = (parts.includes('sheet') || parts.includes('figure')) && !pictures.done;
  const room = wide ? width - 340 - 96 : width - 32;
  const zoom = Math.min(1.25, Math.max(0.3, room / (size.width * MM)));

  return (
    <div ref={root} className={cx('relative h-full', wide ? 'grid grid-cols-[21rem_minmax(0,1fr)] overflow-hidden' : 'overflow-y-auto')}>
      <style>{`@page { size: ${size.css} portrait; margin: 0; }`}</style>
      <Measure measure={column.ref} pieces={all} width={columnWidth(size)} />
      <Measure measure={small.ref} pieces={cardText} width={CARD_TEXT.width} />

      <div className={cx('grid content-start gap-6 p-6', wide && 'overflow-y-auto border-r border-line bg-panel')}>
        <div className="grid justify-items-start gap-3">
          <LinkButton to={`/characters/${character.id}`} variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
            {character.name}
          </LinkButton>
          <h1 className="font-display text-5xl leading-none">Print</h1>
        </div>
        <fieldset className="grid gap-3">
          <legend className="mb-2.5 font-semibold">What to print</legend>
          {PARTS.filter((part) => part.id !== 'cards' || hasCards).map((part) => (
            <Checkbox key={part.id} checked={parts.includes(part.id)} onChange={(on) => setChosen(on ? [...chosen, part.id] : chosen.filter((one) => one !== part.id))}>
              <span className="grid">
                {part.label}
                <span className="text-sm text-soft">{part.help}</span>
              </span>
            </Checkbox>
          ))}
        </fieldset>
        {OFFICIAL[game.id] && (
          <div className="grid gap-2">
            <span className="font-semibold">Layout</span>
            <Segmented
              full
              label="Layout"
              value={style}
              onChange={setStyle}
              options={[
                { value: 'official', label: 'Official style' },
                { value: 'cards', label: 'Our own' },
              ]}
            />
            <p className="text-sm text-soft">Official style: the same boxes in the same places as {OFFICIAL[game.id]!.after}.</p>
          </div>
        )}
        <div className="grid gap-2">
          <span className="font-semibold">Paper</span>
          <Segmented full label="Paper" value={size.id} onChange={setPaperId} options={PAPER.map(({ id, label }) => ({ value: id, label }))} />
        </div>
        <Switch checked={marked} onChange={setMarked} label="With today’s wounds and marks" hint="Off: empty boxes for your pencil" />
        <Button variant="primary" size="lg" icon={Printer} disabled={!count || painting} onClick={() => window.print()}>
          {painting ? 'Taking pictures' : count === 1 ? 'Print 1 page' : `Print ${count} pages`}
        </Button>
        <p className="text-sm text-soft">To keep it as a file, choose “Save as PDF” in the window that opens. If colours are missing, switch on “Background graphics” there.</p>
        {pictures.failed && <Notice tone="warn">The pictures could not be taken. You can print without them.</Notice>}
      </div>

      <div className={cx(wide ? 'h-full overflow-auto p-12' : 'overflow-x-auto p-4')}>
        {!flow ? (
          <div className="grid h-60 place-items-center">
            <Spinner />
          </div>
        ) : count ? (
          <div className="mx-auto grid w-fit gap-10 *:shadow-pop" style={{ zoom }}>
            {pages}
          </div>
        ) : (
          <p className="text-soft">Tick what you want to print.</p>
        )}
      </div>
      {createPortal(<div className="print-root">{pages}</div>, document.body)}
    </div>
  );
}

/** Pictures of the figure for the pages: standing for the sheet, front and back for the paper figure. */
function usePictures(gameId: string): Pictures & { done: boolean; failed: boolean } {
  const { character } = useSheet();
  const [state, setState] = useState<Pictures & { done: boolean; failed: boolean }>({ done: false, failed: false });
  const { appearance, color } = character;
  const key = JSON.stringify(appearance);
  useEffect(() => {
    let off = false;
    const urls: string[] = [];
    const spec = isHumanoidSpec(appearance) ? figureSpec(completeLook(appearance.params), appearance.scale) : appearance;
    const shot = async (turn: number) => {
      const blob = await takePicture(spec, { width: 840, height: 1200, framing: 'body', transparent: true, gameId, color, turn, type: 'image/png' });
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    };
    void (async () => {
      try {
        const body = await shot(0.35);
        if (!off) setState((old) => ({ ...old, body }));
        const front = await shot(0.12);
        const back = await shot(Math.PI - 0.12);
        if (!off) setState({ body, front, back, done: true, failed: false });
      } catch (error) {
        console.error(error);
        if (!off) setState((old) => ({ ...old, done: true, failed: true }));
      }
    })();
    return () => {
      off = true;
      // The pages may still show them for a moment.
      setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), 2000);
    };
  }, [key, color, gameId]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}
