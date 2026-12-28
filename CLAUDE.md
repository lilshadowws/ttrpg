# Tabletop web app

One browser app for many tabletop games: make characters, throw 3D dice, build boards, play at one
table or online. Desktop first. Everything is saved on the device, no account needed.

## Commands

- `npm run dev` starts the app on http://localhost:5173
- `npm run check` runs types, lint and unit tests. Run it before you push.
- `npm run build` builds to `dist/`, which works on any static host (relative paths, hash routes)
- `npm run e2e` runs the browser tests in `tests/e2e`

## Where things live, and who owns them

| Folder | What | Owner |
| --- | --- | --- |
| `src/rules/**` | Game rules and data. No React, no three.js | rules research |
| `src/features/characters/**`, `src/figures/humanoid/**`, `src/figures/*.ts` | Creator, sheet, figures | character creator |
| `src/features/dice/**`, `src/core/dice/types.ts` | Dice engine, tray, workshop | dice roller |
| `src/features/board/**`, `src/figures/creatures/**`, `src/figures/props/**` | Boards, entities, encounters | game master board |
| `src/features/online/**`, `src/core/sync/**` | Host and client, second window, chat, room | online play |
| everything else | Shell, design, storage, session engine, shared 3D, play screen | foundation |

Change files you own freely. In someone else's folder, ask them. In shared files (`src/core/session/slices.ts`,
`src/app/setup.ts`, `src/app/routes.tsx`, `src/figures/builders.ts`) add only your own lines.

Every feature exports page components as the default export of the files named in `src/app/routes.tsx`.
The stand-in pages are there to be replaced.

## Building blocks

- **Chosen game**: `useActiveGame()` (name, colours, instant) and `useRuleset(gameId)` (all data, suspends) from
  `@/core/game`. Every list, picker and preset is filtered by the chosen game. The field is always called `gameId`.
- **Source notes**: every rule says which printed book it is from, or that it is ours. `referenceOf(ruleset, 'spells', spell)` from `@/rules`
  gives `{ kind, line, note, from }`, and every feature on a sheet has it as `feature.reference`. The books are in `src/rules/books.ts`.
- **Saved records**: `collection<T>('characters')` with `list/get/put/save/remove/subscribe`, or the hooks
  `useCollection` and `useDoc`, from `@/core/storage`. Records are plain JSON with
  `{ id, name, gameId?, createdAt, updatedAt }`. Pictures go in `putAsset(blob)`, records keep the id, and
  `useAssetUrl(id)` shows it. Personal settings: `usePref(key, fallback)`.
- **Ids and chance**: `newId()` from `@/core/ids`, `rollDie`, `randomInt` and `seeded` from `@/core/random`.
  `Math.random` and `crypto.randomUUID` are lint errors.
- **At an open table** the table itself applies `outcome.effects` of every roll, once, on the device that rolled. Nobody else does.
- **Dice**: `requestRoll(request)` or `requestSpec(rollSpec, extra)` from `@/core/dice`. The dice never change a
  character. Outside a table, apply `result.outcome.effects` yourself.
- **A running session**: read with `useSession()`, `useSlice('turns')`, `useViewer()`, `useIsGm()`, change with
  `dispatch({ type: 'turns/next', payload: {} })`, all from `@/core/session`. What you read is already
  redacted for the person holding the device, so never show anything from another source.
- **Adding to the session state**: write a `Slice` in your folder (see `src/core/session/slices/turns.ts`), declare its
  actions and state on `SessionActions` and `SessionSlices`, and register it in `src/core/session/slices.ts`.
  Reducers are pure. Dice, ids and times are made before dispatch. Hidden things carry `visibility`.
- **One step for undo**: wrap several dispatches in `together(async () => { … })`. Slices with `keepOnUndo` stay as they are when somebody undoes.
- **Boards** from `@/features/board`: `putOnTable(board)`, `addFoes([entityId])`, `findBoards(gameId, tags)`, `openBoardPicker()`,
  `useTokenPicture(tokenId)`, `useFigurePicture(figure)`. A board changes through a `BoardPatch` (see `model/edit.ts`), in the editor as well as at a table.
- **Addresses with a job**: `/play?board=<own board>`, `/play?adventure=<id>`, `/boards?show=<key>`.
- **Live things that are not saved** (pings, drags, rulers): `sendEvent` and `useSessionEvent`.
- **Files**: `exportRecords([{ kind: 'characters', id }], name)` from `@/core/files` saves records with their pictures as one
  file. Dropping it on the app, or `openFile(file)`, shows what is in it and brings it back. `pickFile(accept)` asks for a file,
  `saveFile(blob, name)` downloads one. Use these instead of a format of your own.
- **Keys**: `useShortcut('mod+k', 'Search', run, { group: 'Board' })` from `@/core/shortcuts`. The ? key lists what works on the screen.
- **Calm**: `lessMotion()` and `useLessMotion()` from `@/core/comfort` instead of the media query. CSS animations stop by themselves.
- **Missing content**: show `<PackNotice ruleset={ruleset} />` from `@/features/settings/PackNotice` where options are chosen. It is
  empty unless `ruleset.needsPack`.
- **Figures**: `buildFigure(spec, options)` from `@/figures` gives a three.js Group with `play`, `update`, `dispose`.
  1 unit is one 5-foot square, the origin is between the feet, looking towards +Z.
- **Offline**: the build writes `sw.js` with a list of all files (`server/offline.ts`). `useOffline()` from `@/core/offline` tells how far it is.
- **Shell slots**: `registerShellSlot('root' | 'status' | 'session', part)` from `@/core/shell`.

## 3D

Every 3D view uses `src/three`, so that they share one look: PBR textures, procedural instancing, planar reflections,
emissive bloom, volumetric light and colour grading. Desktop first, with quality levels for weaker machines.

```tsx
<StageView mood="tavern" background="mood" className="h-full" onStage={(stage) => {
  const floor = new Mesh(new PlaneGeometry(20, 20).rotateX(-Math.PI / 2), createSurface('wood', { mapping: 'world' }));
  floor.receiveShadow = true;
  stage.scene.add(floor);
  stage.addReflection(floor);                     // planar mirror, blurred by the surface's roughness
  stage.addBeam(spotLight, { strength: 1 });      // volumetric beam, cut by real shadows. The light needs castShadow
  stage.addGlow(torchPointLight);                 // glow in the air around a flame
  const stop = stage.onFrame((delta, time) => { figure.update(delta, time); tickWind(time); });
  return () => { stop(); figure.dispose(); };
}} />
```

- `<FigureView spec={figureSpec} mood color animation label className />` shows one figure on a pedestal, to turn by dragging.
- `new Stage(options)` is the same without React. `stage.scene`, `stage.camera`, `stage.setMood(name)`, `stage.setGrade(name, changes)`,
  `stage.snapshot({ width, height, transparent })`, `stage.quality`. `background: 'transparent'` lets the page show through, for overlays.
- `surface(name, options)` gives a shared, cached PBR material, `createSurface` one you own. 38 names in `surfaces/recipes.ts`
  (stone, flagstone, planks, grass, lava, water, gold, steel, felt, leather, skin, scales, fur, crystal, runes …). Use
  `mapping: 'triplanar'` for built shapes without good UVs and `'world'` for floors and walls. Tintable ones take any `color`.
- Glow: `emissive` with `emissiveIntensity` above 1 blooms. No fake glow sprites.
- Many of the same: `scatter(rules)` with `instanced(geometry, material, places)`, `Batch` to merge still meshes, `grassField`, `pebbles`, `crystals`.
- `<StageView rich>` is for a large view that stays open for hours, such as the board: soft shadows, contact shading from medium quality on,
  and care for the graphics card (at most about 60 pictures a second, 30 while nobody touches anything, shadows 30 times a second).
  With automatic quality every view first draws coarser and then steps a level down when the card is busy. `stage.effort` tells how much it does.
- `stage.setSky(look)` after `setMood` gives a procedural sky in high dynamic range that is seen, mirrored and lights the scene.
- In the air: `createMotes({ kind: 'dust' | 'embers' | 'fireflies' | 'snow' | 'rain' | 'magic' })`.
- Own shaders: `patchMaterial(material, patch)`, never `onBeforeCompile` directly, or the patches replace each other.
- `/#/lab?mood=dungeon&floor=obsidian&view=nature&quality=high` shows it all. Software rendering is slow: use `quality=low` in tests.

## Design

The app is a table. Its cloth is dyed in the chosen game's main colour, and things you read or pick up lie on it as
light paper. `/#/lab/ui` shows every shared part. `App.tsx` sets the colours, so a screen never sets them itself.

- **Two materials.** Cloth is the default: light text on a deep colour. Put `className="paper"` on a container and every
  colour inside turns to dark ink on paper. `Card`, `Dialog` and `Popover` are paper, `Panel` and `Drawer` are cloth.
  `className="cloth"` turns it back. Use the same colour names in both.
- **Colours** (Tailwind's own are switched off): `bg-table bg-panel bg-raised bg-sunken`, `border-line border-line-strong`,
  `text-ink text-soft text-faint`, `bg-accent text-accent-ink`, `text-accent-text`, `bg-accent-soft`, the same for `second`,
  and the meaning colours `good warn bad info` (each with `-soft`; on cloth put them on a `paper` element).
- **Type.** `font-display` for names and titles, from `text-2xl` up, and nothing else. Everything else is the default face.
  Text is at least `text-sm`. No all-capitals, no letter-spaced labels. Numbers that change get `nums`.
- **Shape.** Paper cards have cut-in corners (`plaque`, and `Card framed` for the main one). Controls are round-cornered.
  `weave` is the cloth texture for large quiet areas.
- **Parts** from `@/ui`: `Button LinkButton IconButton Menu Popover Dialog Drawer Explain confirm() toast() Tabs Segmented Chip
  Field TextInput TextArea Select NumberStepper Slider Switch Checkbox ColorField SearchInput Card Panel Page PageHeader
  SectionTitle EmptyState Notice Badge Avatar Spinner ProgressBar Pips Kbd Markdown`. Use them before you write your own.
  `Pips` is for things you mark one by one (Hope, wounds, uses). `Explain` puts the meaning behind a rules word.
  `data-tip="Undo"` gives any element a tooltip. `Markdown` shows rules text safely.
- **One main action** per screen has `variant="primary"`. Anything that deletes asks with `confirm({ …, danger: true })` or
  offers Undo in a `toast`.
- Icons: `lucide-react` for the interface, `react-icons/gi` for things in the game world. No emoji.

Words in the interface are short and plain: verbs on buttons, no exclamation marks, no jargon without help.
Explain a rule the moment a beginner needs it. Label games with `GameMeta.name` only.

## Git

A push to `claude/project-thread-0qb4de` publishes the app to https://lilshadowws.github.io/ttrpg/ (`.github/workflows/pages.yml`).
Private content packs lie in `private-packs/`, which git ignores. They must never get into the repository or the published build.

Work on your own branch, based on `claude/project-thread-0qb4de`, and merge that branch into yours often. Push small,
working steps. The foundation merges finished parts into the shared branch. If you add a dependency, commit
`package.json` and `package-lock.json` on their own.
