import { AppWindow, CircleCheck, CloudDownload, Download, FolderOpen, HardDriveDownload, MoreHorizontal, ShieldCheck, Trash2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { setComfort, TEXT_SIZES, useComfort, type Comfort } from '@/core/comfort';
import { exportRecords, fileName, OPENABLE, openFile, pickFile, saveFile } from '@/core/files';
import type { SavedPack } from '@/core/game';
import { useOffline } from '@/core/offline';
import { packContents, packs } from '@/core/packs';
import { setBackend } from '@/core/session';
import { useCollection, usePref } from '@/core/storage';
import { BACKUP_EXTENSION, eraseEverything, removeUnusedPictures, writeBackup } from '@/core/storage/backup';
import { useVolume } from '@/features/dice/prefs';
import { ConnectionSettings } from '@/features/online/ConnectionSettings';
import { useAmbienceVolume } from '@/features/play/volume';
import { getQualityChoice, QUALITY_PREF, type QualityChoice } from '@/three/quality';
import { Button, confirm, Field, GameTag, IconButton, LinkButton, Menu, Page, PageHeader, ProgressBar, Segmented, Select, Slider, Switch, toast } from '@/ui';
import { choosePack } from './PackNotice';

/** Everything that is about this device and not about a game. */
export default function SettingsPage() {
  return (
    <Page className="!max-w-4xl">
      <PageHeader title="Settings">These count for this device only. There is no account, and your things stay in this browser.</PageHeader>
      <div className="mt-8 grid gap-6">
        <Look />
        <Sounds />
        <Things />
        <Packs />
        <Offline />
        <ConnectionSettings />
        <section className="rounded-panel bg-panel p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-3xl">Rules, licences and thanks</h2>
              <p className="mt-1 text-soft">Who wrote the rules this app uses, and whose work it stands on.</p>
            </div>
            <LinkButton to="/credits">Show the credits</LinkButton>
          </div>
        </section>
      </div>
    </Page>
  );
}

function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-panel bg-panel p-6">
      <h2 className="font-display text-3xl">{title}</h2>
      {hint && <p className="mt-1 max-w-prose text-soft">{hint}</p>}
      <div className="mt-5 grid gap-5">{children}</div>
    </section>
  );
}

const QUALITY_HELP: Record<QualityChoice, string> = {
  auto: 'Picks what your computer can draw smoothly.',
  low: 'For old computers and long evenings on battery.',
  medium: 'Shadows, glow and light beams, a little softer.',
  high: 'Mirrors, light beams and fine shadows.',
  ultra: 'Everything at its best. Needs a strong graphics card.',
};

const SIZE_NAMES: Record<string, string> = { '0.9': 'Small', '1': 'Normal', '1.125': 'Large', '1.25': 'Larger', '1.4': 'Largest' };

function Look() {
  const comfort = useComfort();
  const [quality, setQuality] = usePref<QualityChoice>(QUALITY_PREF, 'auto');
  const level = QUALITY_HELP[quality] ? quality : getQualityChoice();
  return (
    <Section title="Look">
      <Field label="3D graphics" hint={QUALITY_HELP[level]}>
        <Segmented
          label="3D graphics"
          value={level}
          onChange={setQuality}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
            { value: 'ultra', label: 'Ultra' },
          ]}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Size of text and buttons">
          <Select
            value={String(comfort.text)}
            onChange={(size) => setComfort({ text: Number(size) })}
            options={TEXT_SIZES.map((size) => ({ value: String(size), label: SIZE_NAMES[String(size)]! }))}
          />
        </Field>
        <Field label="Movement">
          <Select
            value={comfort.motion}
            onChange={(motion) => setComfort({ motion: motion as Comfort['motion'] })}
            options={[
              { value: 'system', label: 'Like my computer' },
              { value: 'full', label: 'All of it' },
              { value: 'less', label: 'As little as possible' },
            ]}
          />
        </Field>
      </div>
      <Switch checked={comfort.contrast} onChange={(contrast) => setComfort({ contrast })} label="Stronger contrast" hint="No pale text, and clear lines around everything" />
    </Section>
  );
}

function Sounds() {
  const [dice, setDice] = useVolume();
  const [scene, setScene] = useAmbienceVolume();
  return (
    <Section title="Sound" hint="Each person at an online table sets their own volume.">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Dice">
          <Slider value={dice} onChange={setDice} step={0.05} />
        </Field>
        <Field label="Sound of the scene" hint="Rain, a tavern, a forest: whatever the game master chooses.">
          <Slider value={scene} onChange={setScene} step={0.05} />
        </Field>
      </div>
    </Section>
  );
}

const megabytes = (bytes: number) => (bytes < 1024 * 1024 ? 'less than 1 MB' : bytes < 1024 ** 3 ? `${Math.round(bytes / 1024 / 1024)} MB` : `${(bytes / 1024 ** 3).toFixed(1)} GB`);

/** How full the browser's storage is, and whether it may be cleared without asking. */
function useStorageState() {
  const [state, setState] = useState<{ used: number; room: number; safe: boolean | null }>();
  const [round, setRound] = useState(0);
  useEffect(() => {
    let live = true;
    const storage = navigator.storage as StorageManager | undefined;
    if (!storage?.estimate) return;
    void Promise.all([storage.estimate(), storage.persisted?.() ?? null]).then(([estimate, safe]) => {
      if (live) setState({ used: estimate.usage ?? 0, room: estimate.quota ?? 0, safe });
    });
    return () => {
      live = false;
    };
  }, [round]);
  return [state, () => setRound((n) => n + 1)] as const;
}

/** The app itself, not what people make with it. */
function Offline() {
  const { files, install } = useOffline();
  if (!files && !install) return null;
  const ready = files !== null && files.have >= files.all;
  return (
    <Section title="Without internet" hint="The app is saved in this browser too, so it opens on a train or in a cellar. Only playing with people on other devices needs a connection.">
      {files && (
        <p className="flex items-center gap-2">
          {ready ? <CircleCheck size={19} className="text-accent-text" /> : <CloudDownload size={19} className="text-soft" />}
          {ready ? 'Ready. Everything is on this device.' : `Getting ready: ${Math.min(99, Math.floor((files.have / files.all) * 100))} percent is here.`}
        </p>
      )}
      {install && (
        <div className="flex flex-wrap items-center gap-4">
          <Button icon={AppWindow} onClick={() => void install()}>
            Install as an app
          </Button>
          <span className="text-sm text-soft">Gives it an icon and a window of its own.</span>
        </div>
      )}
    </Section>
  );
}

function Things() {
  const [storage, refresh] = useStorageState();
  const [busy, setBusy] = useState(false);
  const [last, setLast] = usePref<number | null>('backup.last', null);

  const backup = async () => {
    setBusy(true);
    try {
      const day = new Intl.DateTimeFormat('sv').format(new Date());
      saveFile(await writeBackup(), fileName(`Tabletop ${day}`, BACKUP_EXTENSION));
      setLast(Date.now());
    } catch (error) {
      console.error(error);
      toast({ text: 'The backup could not be written. Try again.', tone: 'bad' });
    }
    setBusy(false);
  };
  const open = async () => {
    const file = await pickFile(OPENABLE);
    if (file) openFile(file);
  };
  const protect = async () => {
    const granted = await navigator.storage.persist();
    refresh();
    toast(granted ? { text: 'Your things stay until you delete them', tone: 'good' } : { text: 'The browser said no. Make a backup now and then.', tone: 'info' });
  };
  const tidy = async () => {
    const freed = await removeUnusedPictures();
    refresh();
    toast(freed ? `Done. ${megabytes(freed)} are free again.` : 'There was nothing to tidy up');
  };
  const erase = async () => {
    const sure = await confirm({
      title: 'Delete everything on this device?',
      body: 'All characters, boards, tables, dice and content packs are removed. This can’t be undone, so make a backup first.',
      action: 'Delete everything',
      danger: true,
    });
    if (!sure) return;
    setBackend(null);
    await eraseEverything();
    location.assign(location.pathname);
    location.reload();
  };

  return (
    <Section title="Your things" hint="Characters, boards, tables and dice are saved in this browser. A backup is one file with all of it. Open it on another computer to go on there.">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" icon={Download} disabled={busy} onClick={() => void backup()}>
          Save a backup
        </Button>
        <Button icon={FolderOpen} onClick={() => void open()}>
          Open a file
        </Button>
        <span className="text-sm text-soft">{last ? `Last backup ${new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', year: 'numeric' }).format(last)}` : 'No backup yet'}</span>
      </div>
      {storage && (
        <div className="rounded-card bg-sunken p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              Used on this device: <strong className="nums">{megabytes(storage.used)}</strong>
              {storage.room > 0 && <span className="text-soft"> of {megabytes(storage.room)}</span>}
            </p>
            <Button size="sm" variant="ghost" icon={HardDriveDownload} onClick={() => void tidy()}>
              Remove unused pictures
            </Button>
          </div>
          {storage.room > 0 && <ProgressBar className="mt-3" value={storage.used} max={storage.room} label="Storage used" />}
          {storage.safe === true && (
            <p className="mt-4 flex items-center gap-2 text-sm text-soft">
              <ShieldCheck size={17} /> Protected: the browser never clears this by itself.
            </p>
          )}
          {storage.safe === false && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-[52ch] text-sm text-soft">When your disk runs full, the browser may clear saved pages. You can ask it to leave this one alone.</p>
              <Button size="sm" icon={ShieldCheck} onClick={() => void protect()}>
                Protect my things
              </Button>
            </div>
          )}
        </div>
      )}
      <div>
        <Button variant="danger" size="sm" icon={Trash2} onClick={() => void erase()}>
          Delete everything
        </Button>
      </div>
    </Section>
  );
}

function Packs() {
  const saved = useCollection<SavedPack>('packs');
  return (
    <Section title="Content packs and homebrew" hint="A pack adds options, creatures and places to a game: things you wrote yourself, or content from a book that may not stand on a public page.">
      {saved && saved.length > 0 && (
        <ul className="grid gap-2">
          {saved.map((pack) => (
            <PackRow key={pack.id} pack={pack} />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={FolderOpen} onClick={() => void choosePack()}>
          Open a pack
        </Button>
        <p className="text-sm text-soft">
          To write your own, open the{' '}
          <Link to="/compendium" className="font-semibold text-accent-text underline underline-offset-3">
            compendium
          </Link>{' '}
          and choose “Make your own”.
        </p>
      </div>
    </Section>
  );
}

function PackRow({ pack }: { pack: SavedPack }) {
  const on = pack.enabled !== false;
  const remove = async () => {
    const sure = await confirm({
      title: `Delete ${pack.name}?`,
      body: 'Characters that use options from it keep them, but show only their names.',
      action: 'Delete the pack',
      danger: true,
    });
    if (!sure) return;
    await packs().remove(pack.id);
    toast({ text: `${pack.name} is gone`, action: { label: 'Undo', run: () => void packs().put(pack) } });
  };
  const download = () => {
    const { enabled: _enabled, createdAt: _createdAt, updatedAt: _updatedAt, ...content } = pack;
    saveFile(JSON.stringify(content, null, 2), fileName(pack.name, 'pack.json'));
  };
  return (
    <li className="flex items-center gap-4 rounded-card bg-raised p-3 pl-4">
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{pack.name}</p>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-soft">
          <GameTag gameId={pack.gameId} /> {packContents(pack)}
        </p>
      </div>
      <Switch checked={on} onChange={(enabled) => void packs().save({ ...pack, enabled })} label={<span className="sr-only">Use {pack.name}</span>} />
      <IconButton icon={Trash2} label="Delete" onClick={() => void remove()} />
      <Menu
        label="More"
        icon={MoreHorizontal}
        items={[
          { label: 'Save as a pack file', icon: Download, hint: 'To share it, or to change it in a text editor', onSelect: download },
          { label: 'Save as an app file', icon: Download, onSelect: () => void exportRecords([{ kind: 'packs', id: pack.id }], pack.name) },
        ]}
      />
    </li>
  );
}
