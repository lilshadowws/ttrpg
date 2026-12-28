import { Suspense, type ReactNode } from 'react';
import { GAMES } from '@/rules';
import { useRuleset, type SavedPack } from '@/core/game';
import { useCollection } from '@/core/storage';
import type { GameMeta, Licence } from '@/rules/types';
import { GameEmblem, Page, PageHeader, SectionTitle } from '@/ui';

/** Whose work is in here. The attributions are shown word for word, as their licences ask. */
export default function CreditsPage() {
  const packs = useCollection<SavedPack>('packs') ?? [];
  return (
    <Page className="!max-w-4xl">
      <PageHeader title="Rules, licences and thanks" />
      <SectionTitle className="mt-10">The games</SectionTitle>
      <div className="mt-4 grid gap-5">
        {GAMES.map((game) => (
          <Suspense key={game.id} fallback={<GameCredits game={game} licences={[game.licence]} />}>
            <LoadedCredits game={game} />
          </Suspense>
        ))}
      </div>

      {packs.some((pack) => pack.licence) && (
        <>
          <SectionTitle className="mt-12">Your content packs</SectionTitle>
          <div className="mt-4 grid gap-5">
            {packs.map(
              (pack) =>
                pack.licence && (
                  <Sheet key={pack.id} title={pack.name}>
                    <LicenceText licence={pack.licence} />
                  </Sheet>
                ),
            )}
          </div>
        </>
      )}

      <SectionTitle className="mt-12">Pictures, letters and code</SectionTitle>
      <div className="mt-4 grid gap-5">
        <Sheet title="Icons">
          <p>
            The icons of the game world are from <Out href="https://game-icons.net">game-icons.net</Out>, made by Lorc, Delapouite and the other
            contributors named there, licensed under <Out href="https://creativecommons.org/licenses/by/3.0/">CC BY 3.0</Out>. They were recoloured. The
            icons of the buttons are from <Out href="https://lucide.dev">Lucide</Out>, under the ISC licence.
          </p>
        </Sheet>
        <Sheet title="Fonts">
          <p>
            Titles are set in Grenze Gotisch by Omnibus-Type, everything else in Hanken Grotesk by Alfredo Marco Pradil. The numbers on the dice can
            also use Almendra, Bungee, Caveat Brush, Cinzel, Metamorphous, Noto Sans Runic, Orbitron, Pirata One, Playfair Display, Press Start 2P and
            Uncial Antiqua. All are under the SIL Open Font License 1.1. <Out href="./licences-fonts.txt">Read the licences of the fonts</Out>.
          </p>
        </Sheet>
        <Sheet title="Software">
          <p>
            Made with React, three.js, Rapier and other open software. <Out href="./licences-software.md">Read the licences of the software</Out>.
          </p>
        </Sheet>
        <Sheet title="Figures, surfaces and sounds">
          <p>
            The bodies of the heroes start from one body made by the <Out href="https://static.makehumancommunity.org">MakeHuman</Out> and MPFB teams, with facial expressions by
            Mika Suominen. They gave it to everyone under <Out href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</Out>. Peoples, faces, hair, fur, scales,
            clothes and all other figures, dice, trays, boards, surfaces and sounds are made by the app itself while it runs.
          </p>
        </Sheet>
      </div>
    </Page>
  );
}

function LoadedCredits({ game }: { game: GameMeta }) {
  const ruleset = useRuleset(game.id);
  const all = [game.licence, ...Object.values(ruleset.sources).map((source) => source.licence)];
  return <GameCredits game={game} licences={all.filter((licence, index) => all.findIndex((other) => other.attribution === licence.attribution) === index)} />;
}

function GameCredits({ game, licences }: { game: GameMeta; licences: Licence[] }) {
  return (
    <Sheet
      title={game.name}
      mark={
        <span className="grid size-10 shrink-0 place-items-center rounded-full text-white" style={{ background: game.theme.primary }}>
          <GameEmblem gameId={game.id} size={24} />
        </span>
      }
    >
      {licences.map((licence) => (
        <LicenceText key={licence.attribution} licence={licence} />
      ))}
    </Sheet>
  );
}

function LicenceText({ licence }: { licence: Licence }) {
  return (
    <div>
      <p>
        <Linked text={licence.attribution} />
      </p>
      {licence.notices?.map((notice) => (
        <p key={notice} className="mt-1 text-soft">
          <Linked text={notice} />
        </p>
      ))}
      {licence.url && (
        <p className="mt-1">
          <Out href={licence.url}>{licence.name}</Out>
        </p>
      )}
    </div>
  );
}

/** Makes the addresses in an attribution clickable without changing a letter of it. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s,;)”"]*[^\s,;.)”"])/);
  return parts.map((part, index) =>
    index % 2 ? (
      <Out key={index} href={part}>
        {part}
      </Out>
    ) : (
      part
    ),
  );
}

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="font-medium break-words text-accent-text underline underline-offset-3">
      {children}
    </a>
  );
}

function Sheet({ title, mark, children }: { title: string; mark?: ReactNode; children: ReactNode }) {
  return (
    <section className="paper rounded-card bg-panel p-6 text-ink">
      <h3 className="flex items-center gap-3 font-display text-2xl">
        {mark}
        {title}
      </h3>
      <div className="mt-3 grid max-w-prose gap-4">{children}</div>
    </section>
  );
}
