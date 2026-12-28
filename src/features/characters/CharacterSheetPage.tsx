import { ArrowLeft, BedDouble, BookHeart, Box, Copy, Download, EllipsisVertical, HeartPulse, PencilLine, Printer, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { type ComponentProps, lazy, Suspense, useEffect, useRef, useState } from 'react';
import { GiKnapsack } from 'react-icons/gi';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { OFFICIAL } from './official/sheets';
import { OnScreen } from './official/OnScreen';
import { gameMeta, useActiveGameId, useRuleset } from '@/core/game';
import { useAssetUrl, useDoc, usePref } from '@/core/storage';
import type { Character } from '@/core/types/character';
import type { Rest } from '@/features/play/rest';
import type { GameMeta } from '@/rules/types';
import { Button, cx, LinkButton, Menu, Segmented, Spinner, Tabs } from '@/ui';
import { PackNotice } from '../settings/PackNotice';
import { Missing } from './CharacterCreatorPage';
import { copyHero, removeHero, saveHeroes } from './library';
import { levelField } from './model';
import { AgainButton } from './sheet/Again';
import { HitButton } from './sheet/Hit';
import { Attacks, Block, Conditions, EdgeSwitch, Features, Notes, Powers, Proficiencies, Skills, Stats, skillGroups, Story, Things, Traits, Vitals } from './sheet/parts';
import { RestAlone } from './sheet/RestAlone';
import { SheetContext, useSheet, useSoloSheet } from './sheet/state';
import { useBox } from './useBox';

const FigureStudio = lazy(() => import('./figure/FigureStudio'));
const PrintStudio = lazy(() => import('./print/PrintStudio'));

/** One hero: a sheet to play with, the figure from all sides, and pages to print. */
export default function CharacterSheetPage() {
  const { id = '' } = useParams();
  const character = useDoc<Character>('characters', id);
  const [active, setActive] = useActiveGameId();
  const gameId = character?.gameId;
  useEffect(() => {
    if (gameId && gameId !== active && gameMeta(gameId)) setActive(gameId);
  }, [gameId, active, setActive]);
  if (character === undefined) return <Waiting />;
  const game = gameMeta(gameId);
  if (!character || !game) return <Missing />;
  return <Loaded key={character.id} character={character} game={game} />;
}

const Waiting = () => (
  <div className="grid h-full place-items-center">
    <Spinner />
  </div>
);

function Loaded({ character, game }: { character: Character; game: GameMeta }) {
  const ruleset = useRuleset(game.id);
  const tools = useSoloSheet(character, ruleset);
  const [search] = useSearchParams();
  const view = search.get('view');
  return (
    <SheetContext value={tools}>
      <Suspense fallback={<Waiting />}>{view === 'figure' ? <FigureStudio game={game} /> : view === 'print' ? <PrintStudio game={game} /> : <Sheet game={game} />}</Suspense>
    </SheetContext>
  );
}

type Section = 'now' | 'powers' | 'things' | 'story';

function Sheet({ game }: { game: GameMeta }) {
  const { character, ruleset, sheet, rechoose } = useSheet();
  const root = useRef<HTMLDivElement>(null);
  const { width } = useBox(root);
  const [section, setSection] = useState<Section>('now');
  const [part, setPart] = useState<'powers' | 'features' | 'things' | 'story'>(sheet.powers.length ? 'powers' : sheet.features.length ? 'features' : 'things');
  const phone = width > 0 && width < 720;
  const columns = width >= 1180 ? 3 : 2;
  const official = OFFICIAL[game.id];
  const [style, setStyle] = usePref<'official' | 'cards'>('sheet-style', 'official');

  if (phone) {
    return (
      <div ref={root} className="flex min-h-full flex-col">
        <div className="grid flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 p-4 pb-24">
          <Header game={game} small />
          <Card className={cx(section !== 'now' && 'hidden')}>
            <Vitals />
            <Conditions />
            <HitButton />
          </Card>
          {section === 'now' && (
            <>
              <Card>
                <Stats />
                <Block title="Roll" aside={<EdgeSwitch />}>
                  <Traits />
                </Block>
              </Card>
              {sheet.attacks.length > 0 && (
                <Card>
                  <Block title="Attacks">
                    <Attacks />
                  </Block>
                </Card>
              )}
              {skillGroups(sheet).map(({ title, help, group }) => (
                <Card key={title}>
                  <Block title={title} help={help}>
                    <Skills group={group} />
                  </Block>
                </Card>
              ))}
            </>
          )}
          {section === 'powers' && (
            <Card>
              {sheet.powers.length > 0 && <Powers />}
              <Block title="What you can do">
                <Features open={sheet.features.length <= 5} />
              </Block>
            </Card>
          )}
          {section === 'things' && (
            <Card>
              <Block title="Things you carry">
                <Things />
              </Block>
            </Card>
          )}
          {section === 'story' && (
            <Card>
              <Block title="Notes">
                <Notes />
              </Block>
              <Story />
              <Proficiencies />
            </Card>
          )}
        </div>
        <nav aria-label="Parts of the sheet" className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-line bg-table pr-20">
          {(
            [
              ['now', 'Now', HeartPulse],
              ['powers', 'Powers', Sparkles],
              ['things', 'Things', GiKnapsack],
              ['story', 'Story', BookHeart],
            ] as const
          ).map(([value, label, Icon]) => (
            <button key={value} type="button" aria-current={section === value ? 'page' : undefined} onClick={() => setSection(value)} className={cx('grid justify-items-center gap-0.5 py-2 text-sm font-semibold', section === value ? 'text-accent-text' : 'text-soft')}>
              <Icon size={22} />
              {label}
            </button>
          ))}
        </nav>
      </div>
    );
  }

  const middle = (
    <>
      <Card>
        <Block title="Roll" aside={<EdgeSwitch />}>
          <Traits className={sheet.traits.length % 4 === 0 && (columns === 2 || width >= 1500) ? '!grid-cols-4' : undefined} />
        </Block>
      </Card>
      {sheet.attacks.length > 0 && (
        <Card>
          <Block title="Attacks">
            <Attacks />
          </Block>
        </Card>
      )}
      {skillGroups(sheet).map(({ title, help, group, count }) => (
        <Card key={title}>
          <Block title={title} help={help}>
            <Skills group={group} columns={count > 5} />
          </Block>
        </Card>
      ))}
    </>
  );

  return (
    <div ref={root} className="mx-auto max-w-[1720px] px-6 py-7 lg:px-9">
      <Header game={game} />
      <PackNotice ruleset={ruleset} className="mt-5" />
      {official && (
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Segmented
            label="How the sheet looks"
            value={style}
            onChange={setStyle}
            options={[
              { value: 'official', label: 'Like the official sheet' },
              { value: 'cards', label: 'As cards' },
            ]}
          />
          {style === 'official' && (
            <>
              <EdgeSwitch />
              <Conditions />
              <HitButton />
              {sheet.powers.length > 0 && <AgainButton character={character} ruleset={ruleset} onSave={rechoose} />}
            </>
          )}
        </div>
      )}
      {official && style === 'official' && width > 0 && (
        <div className="mt-6 grid gap-6">
          <OnScreen game={game} width={width - 72} />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(24rem,1fr))] items-start gap-5">
            <Card>
              <Block title="Things you carry">
                <Things />
              </Block>
            </Card>
            <Card>
              <Block title="Notes">
                <Notes />
              </Block>
            </Card>
          </div>
        </div>
      )}
      <div className={cx(official && style === 'official' ? 'hidden' : 'mt-7 grid items-start gap-5', columns === 3 ? 'grid-cols-[21.5rem_minmax(0,1fr)_minmax(0,1.12fr)]' : 'grid-cols-[21.5rem_minmax(0,1fr)]')}>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          <Card>
            <Vitals />
            <Conditions />
            <HitButton />
          </Card>
          <Card>
            <Stats />
          </Card>
          {sheet.proficiencies.some((one) => one.values.length) && (
            <Card>
              <Proficiencies />
            </Card>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
          {middle}
          {columns === 2 && <Side part={part} setPart={setPart} />}
        </div>
        {columns === 3 && <Side part={part} setPart={setPart} />}
      </div>
    </div>
  );
}

function Side({ part, setPart }: { part: 'powers' | 'features' | 'things' | 'story'; setPart: (part: 'powers' | 'features' | 'things' | 'story') => void }) {
  const { sheet, character } = useSheet();
  return (
    <Card className="!pt-2">
      <Tabs
        compact
        label="More of the sheet"
        value={part}
        onChange={setPart}
        tabs={[
          ...(sheet.powers.length ? [{ value: 'powers' as const, label: sheet.powers.length === 1 ? sheet.powers[0]!.label : 'Powers' }] : []),
          ...(sheet.features.length ? [{ value: 'features' as const, label: 'Features', count: sheet.features.length }] : []),
          { value: 'things' as const, label: 'Things', count: sheet.inventory.length + character.sheet.inventory.length || undefined },
          { value: 'story' as const, label: 'Story' },
        ]}
      />
      {part === 'powers' && <Powers />}
      {part === 'features' && <Features open={sheet.features.length <= 5} />}
      {part === 'things' && <Things />}
      {part === 'story' && (
        <>
          <Block title="Notes">
            <Notes />
          </Block>
          <Story />
        </>
      )}
    </Card>
  );
}

const Card = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cx('paper plaque grid grid-cols-[minmax(0,1fr)] content-start gap-5 bg-panel p-5 shadow-card', className)} {...rest} />;

function Header({ game, small }: { game: GameMeta; small?: boolean }) {
  const { character, ruleset, sheet } = useSheet();
  const navigate = useNavigate();
  const [rest, setRest] = useState<Rest | null>(null);
  const picture = useAssetUrl(character.portrait);
  const level = levelField(ruleset, character.choices);
  const canRise = level !== undefined && character.level < level.max;
  const { rests } = ruleset.play;
  const more = [
    { label: 'Save as a file', icon: Download, onSelect: () => void saveHeroes([character], character.name) },
    { label: 'Make a copy', icon: Copy, onSelect: () => void copyHero(character).then((copy) => navigate(`/characters/${copy.id}`)) },
    { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void removeHero(character).then((gone) => gone && navigate('/characters')) },
  ];
  const extra = [
    { label: 'Print', icon: Printer, onSelect: () => void navigate('?view=print') },
    { label: 'Figure', icon: Box, onSelect: () => void navigate('?view=figure') },
    { label: 'Change', icon: PencilLine, onSelect: () => void navigate(`/characters/${character.id}/edit`) },
    ...(canRise ? [{ label: `Rise to ${game.levels.label.toLowerCase()} ${character.level + 1}`, icon: TrendingUp, onSelect: () => void navigate(`/characters/${character.id}/edit?level=${character.level + 1}`) }] : []),
  ];
  const portrait = (
    <button
      type="button"
      onClick={() => void navigate('?view=figure')}
      aria-label={`See the figure of ${character.name}`}
      className={cx('plaque relative shrink-0 overflow-hidden shadow-card transition-transform hover:scale-[1.03]', small ? 'size-20' : 'size-36')}
      style={{ background: `radial-gradient(circle at 50% 35%, color-mix(in oklab, ${character.color} 60%, #fff 6%), color-mix(in oklab, ${character.color} 45%, #14121a) 75%)` }}
    >
      {picture ? <img src={picture} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center font-display text-6xl text-white">{character.name.slice(0, 1)}</span>}
    </button>
  );
  return (
    <header className="flex items-center gap-5 max-md:gap-3.5">
      {portrait}
      <div className="min-w-0 flex-1">
        {!small && (
          <LinkButton to="/characters" variant="ghost" size="sm" icon={ArrowLeft} className="-ml-3">
            All heroes
          </LinkButton>
        )}
        <h1 className={cx('font-display leading-none text-balance', small ? 'text-4xl' : 'text-6xl')}>{character.name}</h1>
        <p className={cx('mt-1.5 text-soft', small ? 'leading-snug' : 'text-lg')}>
          {sheet.headline}
          {character.pronouns && `, ${character.pronouns}`}
          {character.playerName && !small && `. Played by ${character.playerName}`}
        </p>
        {small && (
          <div className="mt-1 -ml-2 flex">
            {rests.length > 0 && <Menu label="Rest" icon={BedDouble} size="sm" align="start" items={rests.map((one) => ({ label: one.label, hint: one.help, onSelect: () => setRest(one) }))} />}
            <Menu label="More" icon={EllipsisVertical} size="sm" align="start" items={[...extra, ...more]} />
          </div>
        )}
      </div>
      {!small && (
        <div className="flex flex-wrap items-center justify-end gap-2 self-end">
          {rests.length > 0 && (
            <Menu label="Rest" icon={BedDouble} variant="secondary" items={rests.map((one) => ({ label: one.label, hint: one.help, onSelect: () => setRest(one) }))}>
              Rest
            </Menu>
          )}
          {canRise && (
            <Button icon={TrendingUp} onClick={() => void navigate(`/characters/${character.id}/edit?level=${character.level + 1}`)}>
              {game.levels.label} {character.level + 1}
            </Button>
          )}
          <LinkButton to={`/characters/${character.id}/edit`} icon={PencilLine}>
            Change
          </LinkButton>
          <LinkButton to="?view=figure" icon={Box}>
            Figure
          </LinkButton>
          <LinkButton to="?view=print" variant="primary" icon={Printer}>
            Print
          </LinkButton>
          <Menu label="More" icon={EllipsisVertical} items={more} />
        </div>
      )}
      {rest && <RestAlone rest={rest} onClose={() => setRest(null)} />}
    </header>
  );
}
