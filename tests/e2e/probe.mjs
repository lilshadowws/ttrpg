// Temporary: do these relays pass short-lived messages from one stranger to another, and how fast?
import { schnorr } from '@noble/curves/secp256k1.js';
import { sha256 } from '@noble/hashes/sha2.js';
import WebSocket from 'ws';
const hex = (b) => Buffer.from(b).toString('hex');
const secret = schnorr.utils.randomSecretKey();
const pubkey = hex(schnorr.getPublicKey(secret));
const KIND = 21877;
const event = (topic, content) => {
  const e = { pubkey, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [['x', topic]], content };
  const id = sha256(new TextEncoder().encode(JSON.stringify([0, e.pubkey, e.created_at, e.kind, e.tags, e.content])));
  return JSON.stringify(['EVENT', { ...e, id: hex(id), sig: hex(schnorr.sign(id, secret)) }]);
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = (url) => new Promise((resolve, reject) => {
  const s = new WebSocket(url, { origin: 'https://lilshadowws.github.io' });
  const t = setTimeout(() => reject(new Error('open timeout')), 12000);
  s.on('open', () => (clearTimeout(t), resolve(s)));
  s.on('error', (e) => (clearTimeout(t), reject(e)));
});
async function probe(url) {
  const start = Date.now();
  try {
    const [a, b] = await Promise.all([open(url), open(url)]);
    const opened = Date.now() - start;
    const topic = hex(schnorr.utils.randomSecretKey()).slice(0, 32);
    const seen = new Map();
    const notes = new Set();
    let eose = 0;
    const sent = new Map();
    a.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m[0] === 'EVENT') seen.set(m[2].content.slice(0, 6), Date.now());
      else if (m[0] === 'EOSE') eose = Date.now() - start;
      else notes.add(`a ${JSON.stringify(m).slice(0, 120)}`);
    });
    b.on('message', (raw) => {
      const m = JSON.parse(raw);
      if (m[0] === 'OK' && m[2]) return;
      if (m[0] === 'OK') m[1] = '';
      notes.add(`b ${JSON.stringify(m).slice(0, 140)}`);
    });
    a.send(JSON.stringify(['REQ', 'r', { kinds: [KIND], '#x': [topic], limit: 0 }]));
    for (let i = 0; i < 50 && !eose; i++) await wait(100);
    const push = (i, size) => { const key = String(i).padStart(6, '0'); sent.set(key, Date.now()); b.send(event(topic, key + 'A'.repeat(size))); };
    let n = 0;
    for (; n < 5; n++) { push(n, 300); await wait(400); }
    const first = [...sent.keys()].filter((k) => seen.has(k)).length;
    const delays = [...sent.keys()].filter((k) => seen.has(k)).map((k) => seen.get(k) - sent.get(k)).sort((x, y) => x - y);
    for (; n < 65; n++) { push(n, 1000); await wait(33); }
    await wait(2500);
    const burst = [...sent.keys()].slice(5).filter((k) => seen.has(k)).length;
    const big = [];
    for (const size of [8000, 16000, 40000]) { push(n, size); await wait(1500); if (seen.has(String(n).padStart(6, '0'))) big.push(size); n++; }
    a.close(); b.close();
    return `${url}: open ${opened} eose ${eose} | small ${first}/5 median ${delays[delays.length >> 1]} ms | burst ${burst}/60 | big ${big.join(',') || '-'} | ${[...notes].slice(0, 3).join(' ; ')}`;
  } catch (e) { return `${url}: FAILED ${e.message}`; }
}
const hosts = `bucket.coracle.social fanfares.nostr1.com no.str.cr nostr-01.yakihonne.com nostr.azzamo.net nostr.data.haus nostr.hifish.org nostr.liberty.fans nostr.overmind.lol nostr.sathoarder.com nostrelay.circum.space relay.angor.io relay.ditto.pub relay.fundstr.me relay.guggero.org relay.minibolt.info relay.mostro.network relay.nostr.com relay.nostr.net relay.nostrhub.fr relay.notoshi.win relay.primal.net relay.snort.social relay.wavlake.com soloco.nl yabu.me nos.lol relay.damus.io`.split(' ');
for (let i = 0; i < hosts.length; i += 7) for (const line of await Promise.all(hosts.slice(i, i + 7).map((h) => probe(`wss://${h}`)))) console.log('>>', line);
process.exit(0);
