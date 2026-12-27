// Temporary: shows how far each public relay lets us in.
import { lookup } from 'node:dns/promises';
import { randomBytes } from 'node:crypto';
import tls from 'node:tls';

const str = (s) => Buffer.concat([Buffer.from([Buffer.byteLength(s) >> 8, Buffer.byteLength(s) & 255]), Buffer.from(s)]);
function connectPacket({ user, pass, keep = 150 }) {
  const flags = 2 | (user ? 0x80 : 0) | (pass ? 0x40 : 0);
  const body = Buffer.concat([str('MQTT'), Buffer.from([4, flags, keep >> 8, keep & 255]), str(`tt${randomBytes(9).toString('hex')}`), ...(user ? [str(user)] : []), ...(pass ? [str(pass)] : [])]);
  return Buffer.concat([Buffer.from([0x10, body.length]), body]);
}
function frame(data, op = 2) {
  const mask = randomBytes(4);
  const out = Buffer.from(data);
  for (let i = 0; i < out.length; i++) out[i] ^= mask[i & 3];
  const head = out.length < 126 ? Buffer.from([0x80 | op, 0x80 | out.length]) : Buffer.from([0x80 | op, 0x80 | 126, out.length >> 8, out.length & 255]);
  return Buffer.concat([head, mask, out]);
}
async function probe(url, first, { protocol = 'mqtt', origin = 'https://lilshadowws.github.io' } = {}) {
  const u = new URL(url);
  const start = Date.now();
  const steps = [];
  const at = (name) => steps.push(`${name}@${Date.now() - start}`);
  let ips = [];
  try {
    ips = (await lookup(u.hostname, { all: true })).map((a) => a.address);
    at('dns');
  } catch (e) {
    return `${url}: dns ${e.code}`;
  }
  return new Promise((resolve) => {
    const done = (why) => { clearTimeout(timer); socket.destroy(); resolve(`${url} [${protocol ?? '-'}] ${ips.join(',')}: ${steps.join(' ')} => ${why}`); };
    const socket = tls.connect({ host: u.hostname, port: Number(u.port || 443), servername: u.hostname, rejectUnauthorized: false, ALPNProtocols: ['http/1.1'] });
    const timer = setTimeout(() => done('TIMEOUT'), 25_000);
    socket.on('error', (e) => done(`error ${e.code ?? e.message}`));
    socket.on('close', () => done('closed by the other side'));
    socket.on('connect', () => at('tcp'));
    socket.on('secureConnect', () => {
      at(socket.authorized ? 'tls' : `tls-BAD(${socket.authorizationError})`);
      socket.write(`GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\nSec-WebSocket-Version: 13\r\nOrigin: ${origin}\r\n${protocol ? `Sec-WebSocket-Protocol: ${protocol}\r\n` : ''}\r\n`);
    });
    let open = false;
    let buffer = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      if (!open) {
        const end = buffer.indexOf('\r\n\r\n');
        if (end < 0) return;
        const head = buffer.subarray(0, end).toString();
        at(`http(${head.split('\r\n')[0]})`);
        if (!/^HTTP\/1\.1 101/.test(head)) return done('no websocket');
        open = true;
        buffer = buffer.subarray(end + 4);
        socket.write(first);
      }
      if (buffer.length >= 4) done(`answer ${buffer.subarray(0, 60).toString('hex')} ${JSON.stringify(buffer.subarray(2, 90).toString('latin1').replace(/[^\x20-\x7e]/g, '.'))}`);
    });
  });
}
const mqtt = (url, options = {}, extra) => probe(url, frame(connectPacket(options)), extra);
const nostr = (url) => probe(url, frame(Buffer.from(JSON.stringify(['REQ', 'a', { kinds: [21234], '#x': ['probe-nothing'], since: Math.floor(Date.now() / 1000) }])), 1), { protocol: null });
const list = [
  mqtt('wss://broker.emqx.io:8084/mqtt'),
  mqtt('wss://broker.hivemq.com:8884/mqtt'),
  mqtt('wss://test.mosquitto.org:8081/mqtt'),
  mqtt('wss://test.mosquitto.org:8081/'),
  mqtt('wss://public.cloud.shiftr.io/', { user: 'public', pass: 'public' }),
  mqtt('wss://public.cloud.shiftr.io/mqtt', { user: 'public', pass: 'public' }),
  mqtt('wss://broker.connectmq.com:8084/mqtt'),
  mqtt('wss://mqtt.eclipseprojects.io:443/mqtt'),
  ...`bucket.coracle.social fanfares.nostr1.com no.str.cr nostr-01.yakihonne.com nostr-pub.wellorder.net nostr.azzamo.net nostr.chaima.info nostr.data.haus nostr.hifish.org nostr.liberty.fans nostr.overmind.lol nostr.sathoarder.com nostrelay.circum.space relay.angor.io relay.ditto.pub relay.dwadziesciajeden.pl relay.fundstr.me relay.guggero.org relay.masize.com relay.minibolt.info relay.mostro.network relay.nostr.com relay.nostr.net relay.nostrhub.fr relay.notoshi.win relay.primal.net relay.snort.social relay.wavlake.com soloco.nl yabu.me nos.lol relay.damus.io`.split(' ').map((host) => nostr(`wss://${host}/`)),
];
for (const line of list) console.log(await line);
// Once more, alone and later, to tell a slow answer from none.
for (const url of ['wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/', 'wss://public.cloud.shiftr.io/']) console.log('again', await mqtt(url, url.includes('shiftr') ? { user: 'public', pass: 'public' } : {}));
