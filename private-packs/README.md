# Private content packs

Content packs in this folder are loaded when you run the app on your own computer with `npm run dev`. Git
ignores them, so they are never pushed, and `npm run build` leaves them out, so they never end up on a public
website.

Name each file after the game it belongs to, for example `daggerheart-srd.pack.json`. The first part of the
name has to be the game id (`daggerheart`, `twilight-sword`, `dnd5e-2024`, ...).

For a build that only you use, such as one on your own network, `VITE_PRIVATE_PACKS=1 npm run build` puts the
packs in. Do not put that build on a public website.
