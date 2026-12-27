import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { Aedes } from 'aedes';
import type { Plugin } from 'vite';
import { createWebSocketStream, WebSocketServer } from 'ws';

/**
 * A relay of your own. It introduces players to the host and carries their encrypted messages when they can't
 * connect directly. It speaks MQTT over WebSocket, like the public relays the app uses by default, and keeps
 * nothing. `npm run dev` and `npm run preview` have it built in, so a table on a home network needs no internet.
 */
export const RELAY_PATH = '/relay';

/** No message of the app comes near this size. */
const MAX_PACKET = 64 * 1024;

export async function attachRelay(server: Server) {
  const broker = await Aedes.createBroker({
    // Nothing is stored, and nobody may listen in on every room at once.
    authorizePublish: (_client, packet, done) =>
      done(packet.retain || packet.topic.startsWith('$') ? new Error('not allowed') : null),
    authorizeSubscribe: (_client, subscription, done) =>
      done(null, /[#+]/.test(subscription.topic) ? null : subscription),
  });
  // A player who closes the laptop is not worth a crash.
  broker.on('clientError', () => {});
  broker.on('connectionError', () => {});

  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_PACKET,
    handleProtocols: (protocols) => (protocols.has('mqtt') ? 'mqtt' : false),
  });
  sockets.on('connection', (socket, request) => {
    const stream = createWebSocketStream(socket);
    stream.on('error', () => socket.terminate());
    broker.handle(stream, request);
  });

  const onUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    // Other paths belong to someone else, for example to Vite's live reload.
    if (new URL(request.url ?? '/', 'http://relay').pathname !== RELAY_PATH) return;
    sockets.handleUpgrade(request, socket, head, (ws) => sockets.emit('connection', ws, request));
  };
  server.on('upgrade', onUpgrade);

  return {
    broker,
    async close() {
      server.off('upgrade', onUpgrade);
      for (const socket of sockets.clients) socket.terminate();
      sockets.close();
      await new Promise<void>((resolve) => broker.close(() => resolve()));
    },
  };
}

/** Adds the relay to Vite's own servers. */
export function relayPlugin(): Plugin {
  const attach = (server: unknown) => {
    if (server) void attachRelay(server as Server);
  };
  return {
    name: 'tabletop-relay',
    configureServer: (vite) => attach(vite.httpServer),
    configurePreviewServer: (vite) => attach(vite.httpServer),
  };
}
