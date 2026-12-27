/**
 * Lets the app open without internet. Every version keeps all of its own files, so a table that is still open while a
 * new version is published goes on working. `server/offline.ts` fills in the list of files when the app is built.
 */
const { version, first, rest } = __FILES__;
const PREFIX = 'ttrpg-app-';
const CACHE = PREFIX + version;
const HERE = new URL('./', self.location.href).href;
const PAGE = `${HERE}index.html`;
const KNOWN = new Set([...first, ...rest].map((file) => HERE + file));
const PATIENCE = 5000;
/** The files are the same for everyone, whatever the browser asks along with the address. */
const LOOSE = { ignoreVary: true };

/** Files whose name changes with their content are taken over from the version before, the others are downloaded. */
async function keep(cache, file) {
  const url = HERE + file;
  if (await cache.match(url, LOOSE)) return;
  const lasting = file.startsWith('assets/');
  const old = lasting ? await caches.match(url, LOOSE) : undefined;
  const answer = old ?? (await fetch(url, { cache: lasting ? 'default' : 'no-cache' }));
  if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
  await cache.put(url, answer);
}

async function count() {
  const cache = await caches.open(CACHE);
  return { have: (await cache.keys()).length, all: KNOWN.size };
}

let filling = null;
/** Downloads everything the person has not opened yet, one file after the other. */
async function fill(tell) {
  const cache = await caches.open(CACHE);
  for (const [index, file] of rest.entries()) {
    await keep(cache, file);
    if (index % 5 === 0) tell(await count());
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(first.map((file) => keep(cache, file)))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const [port] = event.ports;
  const tell = (state) => port?.postMessage(state);
  if (event.data === 'fill') {
    // Without a connection the rest follows on the next visit.
    filling ??= fill(tell)
      .catch(() => {})
      .finally(() => (filling = null));
    event.waitUntil(filling.then(count).then((state) => tell({ ...state, done: true })));
  }
  if (event.data === 'count') event.waitUntil(count().then((state) => tell({ ...state, done: true })));
});

/** The newest page when there is internet, and the saved one when there is none or it takes too long. */
async function openPage(request) {
  const late = new Promise((_, reject) => setTimeout(() => reject(new Error('Too slow')), PATIENCE));
  try {
    // An old page from the browser's own memory would ask for files that a newer version has replaced.
    const answer = await Promise.race([fetch(request, { cache: 'no-cache' }), late]);
    if (answer.ok) return answer;
  } catch {
    // The saved page opens instead.
  }
  return (await caches.match(PAGE, { cacheName: CACHE, ...LOOSE })) ?? fetch(request);
}

async function openFile(event, url) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(url, LOOSE);
  if (kept) return kept;
  const answer = await fetch(event.request);
  if (answer.ok) event.waitUntil(cache.put(url, answer.clone()));
  return answer;
}

self.addEventListener('fetch', (event) => {
  const { method, mode, url } = event.request;
  if (method !== 'GET' || !url.startsWith(HERE)) return;
  const address = url.replace(/[?#].*$/, '');
  if (mode === 'navigate' && (address === HERE || address === PAGE)) event.respondWith(openPage(event.request));
  else if (KNOWN.has(address)) event.respondWith(openFile(event, address));
});
