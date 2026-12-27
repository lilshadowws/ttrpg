import { ArrowRight } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CODE_LENGTH, normalizeRoomCode } from '@/core/sync/net/roomCode';
import { Button, cx } from '@/ui';
import { invitePath, readInvite } from '../config';

/** Shows ABCD-EFGH while someone types abcdefgh. */
function pretty(text: string): string {
  const plain = text.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, CODE_LENGTH);
  return plain.length > 4 ? `${plain.slice(0, 4)}-${plain.slice(4)}` : plain;
}

/** A field for the code. It also takes a whole invite link. */
export function CodeEntry({
  kind = 'join',
  initial = '',
  className,
}: {
  kind?: 'join' | 'watch';
  initial?: string;
  className?: string;
}) {
  const navigate = useNavigate();
  const [text, setText] = useState(() => pretty(initial));
  const [wrong, setWrong] = useState(false);

  const go = (input: string): boolean => {
    const invite = readInvite(input);
    const code = invite && normalizeRoomCode(invite.code);
    if (!code) return false;
    void navigate(invitePath({ ...invite, code }, kind));
    return true;
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!go(text)) setWrong(true);
  };

  return (
    <form onSubmit={submit} className={className}>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Table code"
          aria-invalid={wrong || undefined}
          placeholder="K7QM-2XTR"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={text}
          onChange={(event) => {
            setWrong(false);
            const { value } = event.target;
            // Somebody pasted the whole link.
            if (value.includes('/') && go(value)) return;
            setText(pretty(value));
          }}
          className={cx(
            'nums h-15 min-w-0 flex-1 basis-60 rounded-control border border-line bg-sunken px-4 text-center text-3xl font-bold tracking-wider',
            'placeholder:text-line-strong focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-invalid:border-bad',
          )}
        />
        <Button type="submit" variant="primary" className="!h-15 px-6 max-sm:grow" iconRight={ArrowRight}>
          {kind === 'join' ? 'Join' : 'Show'}
        </Button>
      </div>
      <p className={cx('mt-2 text-sm', wrong ? 'text-bad' : 'text-faint')} role={wrong ? 'alert' : undefined}>
        {wrong
          ? 'A code has eight letters and digits. Check it once more.'
          : 'Eight letters and digits, or paste the whole link.'}
      </p>
    </form>
  );
}
