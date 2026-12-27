import { Copy, Dices, MoreHorizontal, Pencil, Plus, Save, Shield, Swords, Trash2, Users } from 'lucide-react';
import { useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Chip,
  ColorField,
  confirm,
  Dialog,
  Drawer,
  EmptyState,
  Explain,
  Field,
  IconButton,
  Kbd,
  Markdown,
  Menu,
  Notice,
  NumberStepper,
  Page,
  PageHeader,
  Panel,
  Pips,
  ProgressBar,
  SearchInput,
  SectionTitle,
  Segmented,
  Select,
  Slider,
  Spinner,
  Switch,
  Tabs,
  TextArea,
  TextInput,
  toast,
} from '@/ui';

/** Every shared interface part on one page. Not linked from the app. */
export default function UiPage() {
  const [tab, setTab] = useState<'one' | 'two' | 'three'>('one');
  const [mode, setMode] = useState<'grid' | 'list' | 'cards'>('grid');
  const [text, setText] = useState('Mira Oakenfold');
  const [number, setNumber] = useState(12);
  const [part, setPart] = useState(0.6);
  const [on, setOn] = useState(true);
  const [color, setColor] = useState('#d9776a');
  const [query, setQuery] = useState('');
  const [card, setCard] = useState(1);
  const [hope, setHope] = useState(3);
  const [dialog, setDialog] = useState(false);
  const [drawer, setDrawer] = useState(false);

  return (
    <Page>
      <PageHeader
        title="Interface parts"
        actions={
          <>
            <Button icon={Copy}>Copy</Button>
            <Button variant="primary" icon={Save} onClick={() => toast({ text: 'Character saved', tone: 'good', action: { label: 'Undo', run: () => undefined } })}>
              Save character
            </Button>
          </>
        }
      >
        Everything the screens are built from, in the colours of the chosen game.
      </PageHeader>

      <Tabs
        className="mt-6"
        label="Parts"
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'one', label: 'Actions', icon: Swords },
          { value: 'two', label: 'Forms', count: 12 },
          { value: 'three', label: 'Cards', icon: Shield },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Panel className="grid gap-4">
          <SectionTitle>Buttons</SectionTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary">Start playing</Button>
            <Button>Open</Button>
            <Button variant="ghost">Cancel</Button>
            <Button variant="danger" icon={Trash2}>
              Delete
            </Button>
            <Button disabled>Not yet</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg" variant="primary" icon={Dices}>
              Roll 2d12
            </Button>
            <Button size="sm">Small</Button>
            <IconButton icon={Pencil} label="Rename" />
            <IconButton icon={Dices} label="Dice tray" active />
            <Menu
              label="More"
              icon={MoreHorizontal}
              items={[
                { label: 'Make a copy', icon: Copy, onSelect: () => toast('Copied') },
                { label: 'Share', icon: Users, hint: 'Sends a file', onSelect: () => toast('Shared') },
                'line',
                { label: 'Delete', icon: Trash2, danger: true, onSelect: () => void confirm({ title: 'Delete Mira?', body: 'The character and its figure are removed from this device.', action: 'Delete character', danger: true }) },
              ]}
            />
            <Kbd>Ctrl Z</Kbd>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              label="View"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'grid', label: 'Grid' },
                { value: 'list', label: 'List' },
                { value: 'cards', label: 'Cards' },
              ]}
            />
            <Chip selected>All</Chip>
            <Chip count={14}>Spells</Chip>
            <Chip count={3}>Weapons</Chip>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge>Level 3</Badge>
            <Badge tone="accent">Ready</Badge>
            <Badge tone="second">Ranger</Badge>
            <Badge tone="good">Online</Badge>
            <Badge tone="warn">Wounded</Badge>
            <Badge tone="bad">Down</Badge>
            <Badge tone="info">New</Badge>
          </div>
          <Notice tone="info" icon={Shield}>
            Your roll has to reach the <Explain term="Difficulty">The number the game master sets before you roll.</Explain>.
          </Notice>
          <Notice tone="bad">This file is not a character.</Notice>
          <div className="flex gap-2">
            <Button onClick={() => setDialog(true)}>Open a dialog</Button>
            <Button onClick={() => setDrawer(true)}>Open a drawer</Button>
            <Spinner />
          </div>
        </Panel>

        <Panel className="grid gap-4">
          <SectionTitle>Forms</SectionTitle>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name" hint="Shown on the table.">
              <TextInput value={text} onChange={(event) => setText(event.target.value)} />
            </Field>
            <Field label="Class" error="Choose a class first.">
              <Select
                value="ranger"
                onChange={() => undefined}
                options={[
                  { value: 'ranger', label: 'Ranger' },
                  { value: 'wizard', label: 'Wizard' },
                ]}
              />
            </Field>
            <Field label="Hit points">
              <NumberStepper value={number} onChange={setNumber} min={0} max={40} />
            </Field>
            <Field label="Height">
              <Slider value={part} onChange={setPart} />
            </Field>
          </div>
          <Field label="Story">
            <TextArea rows={2} placeholder="Where do you come from?" />
          </Field>
          <Switch checked={on} onChange={setOn} label="Show the grid" hint="Only you see this." />
          <Checkbox checked={on} onChange={setOn}>
            Roll in secret
          </Checkbox>
          <ColorField label="Cloak" value={color} onChange={setColor} swatches={['#d9776a', '#5f9e6e', '#6a8fd0', '#d9b25a', '#9a78c8']} />
          <SearchInput value={query} onChange={setQuery} placeholder="Search spells" />
          <ProgressBar value={18} max={27} label="Hit points" text="18 of 27" color="#c8453b" />
          <Pips value={hope} max={6} onChange={setHope} label="Hope" shape="diamond" />
        </Panel>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {['Elf', 'Dwarf', 'Human', 'Orc'].map((name, index) => (
          <Card key={name} selected={card === index} onClick={() => setCard(index)} className="p-5">
            <h3 className="font-display text-3xl">{name}</h3>
            <p className="mt-2 text-soft">Long-lived people of the deep woods, quick with a bow.</p>
            <span className="mt-4 flex flex-wrap gap-1.5">
              <Badge>Dark sight</Badge>
              <Badge tone="second">Easy</Badge>
            </span>
          </Card>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-7">
          <Markdown>{`## Sleep\n\n*1st-level enchantment*\n\nEach creature in a **5-foot** sphere falls asleep. Roll \`5d8\`.\n\n- Undead are immune\n- Elves are too\n\n| Slot | Dice |\n| --- | --- |\n| 1 | 5d8 |\n| 2 | 7d8 |\n\n> Shake a friend to wake them.`}</Markdown>
        </Card>
        <div className="grid gap-4">
          <EmptyState icon={Users} title="No characters yet" action={<Button variant="primary" icon={Plus}>Make a character</Button>}>
            Your characters live here. Start with a ready-made one or build your own.
          </EmptyState>
          <div className="flex gap-3">
            <Avatar name="Mira Oakenfold" />
            <Avatar name="Bo" color="#3a7ca5" size={56} />
          </div>
        </div>
      </div>

      <Dialog
        open={dialog}
        onClose={() => setDialog(false)}
        title="New table"
        description="Everyone at this table plays the same game."
        actions={
          <>
            <Button variant="ghost" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setDialog(false)}>
              Create table
            </Button>
          </>
        }
      >
        <Field label="Name">
          <TextInput defaultValue="The sunken bell" />
        </Field>
      </Dialog>
      <Drawer open={drawer} onClose={() => setDrawer(false)} title="Mira Oakenfold">
        <p>Level 3 elf ranger</p>
      </Drawer>
    </Page>
  );
}
