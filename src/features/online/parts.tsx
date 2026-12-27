import { Check, Copy } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ComponentProps } from 'react';
import { encode } from 'uqr';
import { formatRoomCode } from '@/core/sync/net/roomCode';
import type { LinkStatus } from '@/core/sync/net/link';
import { Button, cx, toast } from '@/ui';
import { connectionWords } from './words';

/** Copies text, also on plain http pages, where the clipboard interface is missing. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Not allowed. The old way may still work.
  }
  const box = document.createElement('textarea');
  box.value = text;
  box.style.position = 'fixed';
  box.style.opacity = '0';
  // Inside an open dialog, only its own content can take the focus.
  const place = document.querySelector('dialog[open]') ?? document.body;
  place.append(box);
  box.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    box.remove();
  }
}

function useCopied(): [boolean, (text: string) => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return [
    copied,
    (text) =>
      void copyText(text).then((done) => {
        if (!done) {
          toast({ text: 'Could not copy it. Select the text and copy it yourself.', tone: 'bad' });
          return;
        }
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 2_000);
      }),
  ];
}

export function CopyButton({
  text,
  children,
  ...rest
}: { text: string; children: string } & Omit<
  ComponentProps<typeof Button>,
  'onClick' | 'children'
>) {
  const [copied, copy] = useCopied();
  return (
    <Button icon={copied ? Check : Copy} onClick={() => copy(text)} aria-live="polite" {...rest}>
      {copied ? 'Copied' : children}
    </Button>
  );
}

/** The room code, large enough to read out loud. Click to copy it. */
export function CodePlate({ code, className }: { code: string; className?: string }) {
  const [copied, copy] = useCopied();
  const text = formatRoomCode(code);
  return (
    <button
      type="button"
      onClick={() => copy(text)}
      aria-label={`Code ${[...code].join(' ')}. Copy it`}
      className={cx(
        'group flex items-center gap-3 rounded-control bg-sunken px-4 py-2 text-left hover:bg-raised',
        className,
      )}
    >
      <span className="nums text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-wider">
        {text}
      </span>
      <span className="ml-auto text-faint group-hover:text-ink">
        {copied ? <Check size={20} /> : <Copy size={20} />}
      </span>
    </button>
  );
}

/** A code that phones and tablets can read with their camera. Always dark on white, or they can't. */
export function QrCode({
  text,
  size = 180,
  className,
}: {
  text: string;
  size?: number;
  className?: string;
}) {
  const [path, count] = useMemo(() => {
    const { data, size: modules } = encode(text, { ecc: 'M', border: 2 });
    let d = '';
    data.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (!row[x]) continue;
        const from = x;
        while (row[x + 1]) x++;
        d += `M${from} ${y}h${x - from + 1}v1H${from}z`;
      }
    });
    return [d, modules];
  }, [text]);
  return (
    <svg
      viewBox={`0 0 ${count} ${count}`}
      width={size}
      height={size}
      role="img"
      aria-label="QR code of the invite link"
      shapeRendering="crispEdges"
      className={cx('shrink-0 rounded-control bg-white', className)}
    >
      <path d={path} fill="#111" />
    </svg>
  );
}

const DOT = { good: 'bg-good', warn: 'bg-warn', bad: 'bg-bad' } as const;

export function Dot({ tone, className }: { tone: keyof typeof DOT; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block size-2.5 shrink-0 rounded-full',
        DOT[tone],
        tone !== 'good' && 'animate-pulse',
        className,
      )}
    />
  );
}

/** How well somebody is connected, in a few words. */
export function Connection({
  status,
  className,
}: {
  status: LinkStatus | null;
  className?: string;
}) {
  const { text, tone, detail } = connectionWords(status);
  return (
    <span
      data-tip={detail}
      className={cx('nums inline-flex items-center gap-1.5 text-sm text-soft', className)}
    >
      <Dot tone={tone} />
      {text}
    </span>
  );
}

