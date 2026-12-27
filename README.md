# Tabletop

One table for many games, in the browser: pick a game, make a character with a 3D figure, build a board, throw 3D
dice, and play together on one screen or online.

```
npm install
npm run dev
```

Then open http://localhost:5173. `npm run build` makes a static site in `dist/` that runs on any web host.

## Playing online

The game master opens a table, chooses "Invite people online" and sends the link or the code. Nobody needs an account,
and there is no server of ours: the table lives in the game master's browser, which has to stay open.

- Browsers find each other through free public relays, then connect directly where the networks allow it. Otherwise
  the relays carry the messages. Everything is encrypted, and the code of the table is the key.
- Nobody promises that the free relays stay up, so the app uses nine of them at once. One that works is enough.
- "Online" in the app has a connection test, and a field for a relay of your own (any MQTT server with WebSockets).
- To build the app with other relays, set `VITE_RELAY_URLS` (separated by commas) and `VITE_ICE_SERVERS` (JSON).
- `npm run dev` and `npm run preview` bring a relay along, for a table at home without internet.

`npm run e2e -- online` plays a game with several browsers. With `PUBLIC_RELAYS=1`, `npm run e2e -- relays` does it over
the public relays.

See [CLAUDE.md](CLAUDE.md) for how the code is organised.
