import { deflateSync, inflateSync } from 'fflate';
import { concat, fromUtf8, readU32, utf8, writeU32 } from './bytes';

/** What travels over a link: JSON, squeezed when it is worth it, or a file with a JSON label. */
export type Message =
  { kind: 'json'; value: unknown } | { kind: 'file'; label: unknown; bytes: Uint8Array };

const PLAIN = 0;
const SQUEEZED = 1;
const FILE = 2;

const WORTH_SQUEEZING = 700;
/** The largest message once unpacked. A small packet can unpack to something enormous, on purpose. */
const MAX_UNPACKED = 48 * 1024 * 1024;

export function encodeJson(value: unknown): Uint8Array {
  const text = utf8(JSON.stringify(value));
  if (text.length < WORTH_SQUEEZING) return concat(Uint8Array.of(PLAIN), text);
  const head = new Uint8Array(5);
  head[0] = SQUEEZED;
  writeU32(head, 1, text.length);
  return concat(head, deflateSync(text));
}

export function encodeFile(label: unknown, bytes: Uint8Array): Uint8Array {
  const text = utf8(JSON.stringify(label));
  const head = new Uint8Array(5);
  head[0] = FILE;
  writeU32(head, 1, text.length);
  return concat(head, text, bytes);
}

/** Null for anything that can't be read. */
export function decodeMessage(data: Uint8Array): Message | null {
  try {
    switch (data[0]) {
      case PLAIN:
        return { kind: 'json', value: JSON.parse(fromUtf8(data.subarray(1))) };
      case SQUEEZED: {
        const size = readU32(data, 1);
        if (data.length < 5 || size > MAX_UNPACKED) return null;
        // Unpacking stops at the announced size, whatever the data claims.
        const text = inflateSync(data.subarray(5), { out: new Uint8Array(size) });
        return { kind: 'json', value: JSON.parse(fromUtf8(text)) };
      }
      case FILE: {
        const length = readU32(data, 1);
        if (data.length < 5 + length) return null;
        return {
          kind: 'file',
          label: JSON.parse(fromUtf8(data.subarray(5, 5 + length))),
          bytes: data.slice(5 + length),
        };
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}
