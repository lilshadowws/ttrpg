import { sha256 } from '@noble/hashes/sha2.js';
import type { AssetId } from '../storage/assets';
import { toHex } from './net/bytes';
import type { Clock } from './net/clock';
import { isRecord, type AssetLabel } from './protocol';

/**
 * Pictures and other files that belong to a table. The shared state only names them, and a device that doesn't have
 * one asks for it. The game master's device hands them on.
 */
export interface FileStore {
  get(id: AssetId): Promise<Blob | undefined>;
  /** Saves a file and returns its id, which is a hash of the content. */
  put(blob: Blob): Promise<AssetId>;
}

/** Someone who can be asked for a file, or be given one. */
export interface FilePeer {
  /** False while asking makes no sense, for example because the person is away. */
  readonly ready: boolean;
  ask(id: AssetId): void;
  give(label: AssetLabel, bytes: Uint8Array): void;
  /** Tells that we don't have it. */
  miss(id: AssetId): void;
}

const LARGEST = 20 * 1024 * 1024;
const PATIENCE = 45_000;
/** Pages could run as code. Everything unexpected is treated as plain data. */
const HARMLESS = /^(image\/(png|jpeg|webp|gif|avif|svg\+xml)|audio\/[\w.+-]+|model\/[\w.+-]+)$/;

const looksLikeId = (id: unknown): id is AssetId =>
  typeof id === 'string' && /^[0-9a-f]{20,64}$/.test(id);

/** Ids made with SHA-256 can be checked. Pages on plain http use another hash, which can't. */
function matches(id: AssetId, bytes: Uint8Array): boolean {
  return id.length !== 40 || toHex(sha256(bytes).subarray(0, 20)) === id;
}

interface Wish {
  asked: Set<FilePeer>;
  settle(blob: Blob | undefined): void;
  result: Promise<Blob | undefined>;
}

export class FileTransfer {
  private readonly store: FileStore;
  private readonly clock: Clock;
  private readonly wishes = new Map<AssetId, Wish>();

  constructor(store: FileStore, clock: Clock) {
    this.store = store;
    this.clock = clock;
  }

  /** Gets a file that isn't on this device. Asks everyone at once and takes the first that arrives. */
  fetch(id: AssetId, peers: readonly FilePeer[]): Promise<Blob | undefined> {
    if (!looksLikeId(id)) return Promise.resolve(undefined);
    let wish = this.wishes.get(id);
    if (!wish) {
      let settle: (blob: Blob | undefined) => void = () => {};
      const result = new Promise<Blob | undefined>((resolve) => (settle = resolve));
      const cancel = this.clock.after(PATIENCE, () => settle(undefined));
      wish = { asked: new Set(), settle, result };
      this.wishes.set(id, wish);
      void result.then(() => {
        cancel();
        this.wishes.delete(id);
      });
    }
    this.askMore(id, wish, peers);
    return wish.result;
  }

  /** Someone new arrived who may have what is still missing. */
  retry(peers: readonly FilePeer[]): void {
    for (const [id, wish] of this.wishes) this.askMore(id, wish, peers);
  }

  private askMore(id: AssetId, wish: Wish, peers: readonly FilePeer[]): void {
    for (const peer of peers) {
      if (!peer.ready || wish.asked.has(peer)) continue;
      wish.asked.add(peer);
      peer.ask(id);
    }
  }

  /** Answers a request. `find` looks further than this device when the file isn't here. */
  async serve(
    id: unknown,
    peer: FilePeer,
    find?: (id: AssetId) => Promise<Blob | undefined>,
  ): Promise<void> {
    if (!looksLikeId(id)) return;
    let blob: Blob | undefined;
    try {
      blob = await (find ? find(id) : this.store.get(id));
    } catch {
      blob = undefined;
    }
    if (!blob || blob.size > LARGEST) {
      peer.miss(id);
      return;
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (peer.ready) peer.give({ asset: id, type: blob.type }, bytes);
  }

  /** A peer doesn't have it. When nobody has, waiting longer is pointless. */
  missed(id: unknown, peer: FilePeer): void {
    const wish = typeof id === 'string' ? this.wishes.get(id) : undefined;
    if (!wish) return;
    wish.asked.delete(peer);
    if (wish.asked.size === 0) wish.settle(undefined);
  }

  async received(label: unknown, bytes: Uint8Array, peer: FilePeer): Promise<void> {
    if (!isRecord(label) || !looksLikeId(label.asset)) return;
    const wish = this.wishes.get(label.asset);
    // Only what was asked for, and only when it is what it claims to be.
    if (!wish) return;
    if (bytes.length > LARGEST || !matches(label.asset, bytes)) {
      this.missed(label.asset, peer);
      return;
    }
    const type =
      typeof label.type === 'string' && HARMLESS.test(label.type)
        ? label.type
        : 'application/octet-stream';
    wish.settle(new Blob([bytes as Uint8Array<ArrayBuffer>], { type }));
  }
}
