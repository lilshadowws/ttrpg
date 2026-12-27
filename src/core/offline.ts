import { create } from 'zustand';

/** What the browser says when the app may be installed like a program. */
interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface OfflineState {
  /** How many of the app's own files are saved in this browser. Null where that is not possible, as in development. */
  files: { have: number; all: number } | null;
  /** Installs the app with an icon and a window of its own. Null when the browser does not offer it. */
  install: (() => Promise<void>) | null;
}

export const useOffline = create<OfflineState>(() => ({ files: null, install: null }));

const CALM = 8000;

function ask(worker: ServiceWorker, question: 'fill' | 'count'): void {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }: MessageEvent<{ have: number; all: number; done?: boolean }>) => {
    useOffline.setState({ files: { have: data.have, all: data.all } });
    if (data.done) port1.close();
  };
  worker.postMessage(question, [port2]);
}

/** Keeps the app in the browser, so that it opens without internet from the second visit on. */
export function startOffline(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    const offer = event as InstallPrompt;
    useOffline.setState({
      install: async () => {
        await offer.prompt();
        useOffline.setState({ install: null });
      },
    });
  });
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const { serviceWorker } = navigator;
  serviceWorker
    .register('./sw.js')
    .then(() => serviceWorker.ready)
    .then(({ active }) => {
      if (!active) return;
      ask(active, 'count');
      // What the person opens first goes first. Whoever saves data only keeps what they open.
      const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
      if (!saving) setTimeout(() => ask(active, 'fill'), CALM);
    })
    .catch((error: unknown) => console.warn('The app can not be kept for use without internet', error));
}

/** After an update, an old page may ask for a part that is gone. Loading the page again brings the new version. */
export function reloadWhenOutdated(): void {
  const KEY = 'ttrpg.reloaded';
  window.addEventListener('vite:preloadError', (event) => {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 20_000 || !navigator.onLine) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    event.preventDefault();
    location.reload();
  });
}
