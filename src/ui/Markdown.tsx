import { Fragment, useContext, useMemo, type ReactNode } from 'react';
import { cx } from './cx';
import { NameLinkContext } from './links';

/**
 * Shows rules text written in simple Markdown: headings, lists, tables, bold, italic, code, quotes, links
 * and line breaks. Builds React elements, never HTML strings, so text from other people is safe.
 * `[[Name]]` and `[[Name|other words]]` become whatever the `NameLinkContext` around it makes of them.
 */
export function Markdown({ children, className, small }: { children: string; className?: string; small?: boolean }) {
  const blocks = useMemo(() => parse(children), [children]);
  return (
    <div className={cx('grid gap-3 [overflow-wrap:anywhere]', small && 'gap-2 text-[0.9375rem]', className)}>
      {blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </div>
  );
}

interface Item {
  text: string;
  children: Item[];
}
type BlockNode =
  | { kind: 'text'; text: string }
  | { kind: 'title'; level: number; text: string }
  | { kind: 'list'; ordered: boolean; items: Item[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'quote'; blocks: BlockNode[] }
  | { kind: 'line' };

const BULLET = /^(\s*)(?:[-*•]|(\d+)[.)])\s+(.*)$/;
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, '|'));

export function parse(source: string): BlockNode[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks: BlockNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }
    const title = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line);
    if (title) {
      blocks.push({ kind: 'title', level: title[1]!.length, text: title[2]! });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ kind: 'line' });
      i++;
      continue;
    }
    if (line.trim().startsWith('>')) {
      const inner: string[] = [];
      while (i < lines.length && lines[i]!.trim().startsWith('>')) inner.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      blocks.push({ kind: 'quote', blocks: parse(inner.join('\n')) });
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) rows.push(cells(lines[i++]!));
      blocks.push({ kind: 'table', head, rows });
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      const ordered = bullet[2] !== undefined;
      const items: Item[] = [];
      while (i < lines.length) {
        const next = BULLET.exec(lines[i]!);
        if (next) {
          const deeper = next[1]!.length >= 2 && items.length > 0;
          (deeper ? items[items.length - 1]!.children : items).push({ text: next[3]!, children: [] });
        } else if (lines[i]!.trim() && /^\s{2,}/.test(lines[i]!) && items.length) {
          const last = items[items.length - 1]!;
          last.text += ` ${lines[i]!.trim()}`;
        } else break;
        i++;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }
    const text: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|>)/.test(lines[i]!) && !BULLET.test(lines[i]!)) text.push(lines[i++]!);
    blocks.push({ kind: 'text', text: text.join('\n') });
  }
  return blocks;
}

function Block({ block }: { block: BlockNode }): ReactNode {
  switch (block.kind) {
    case 'text':
      return <p>{inline(block.text)}</p>;
    case 'title':
      return block.level <= 2 ? (
        <h3 className="mt-2 font-display text-2xl">{inline(block.text)}</h3>
      ) : (
        <h4 className="mt-1 text-lg leading-snug font-bold">{inline(block.text)}</h4>
      );
    case 'line':
      return <hr className="border-line" />;
    case 'quote':
      return (
        <blockquote className="grid gap-2 rounded-control bg-raised px-4 py-3 text-soft">
          {block.blocks.map((inner, index) => (
            <Block key={index} block={inner} />
          ))}
        </blockquote>
      );
    case 'list':
      return <List items={block.items} ordered={block.ordered} />;
    case 'table':
      return (
        <div className="overflow-x-auto">
          <table className="nums w-full border-collapse text-left text-[0.9375rem]">
            <thead>
              <tr>
                {block.head.map((cell, index) => (
                  <th key={index} className="border-b-2 border-line-strong px-2 py-1.5 align-bottom font-semibold">
                    {inline(cell)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, index) => (
                <tr key={index} className="border-b border-line last:border-0">
                  {block.head.map((_, column) => (
                    <td key={column} className="px-2 py-1.5 align-top">
                      {inline(row[column] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

function List({ items, ordered }: { items: Item[]; ordered: boolean }) {
  const Tag = ordered ? 'ol' : 'ul';
  return (
    <Tag className={cx('grid gap-1.5 pl-5 marker:text-faint', ordered ? 'list-decimal' : 'list-disc')}>
      {items.map((item, index) => (
        <li key={index}>
          {inline(item.text)}
          {item.children.length > 0 && <List items={item.children} ordered={false} />}
        </li>
      ))}
    </Tag>
  );
}

function Named({ name, shown }: { name: string; shown: string }) {
  return useContext(NameLinkContext)?.(name, shown) ?? shown;
}

const TOKEN = /(\*\*\*|___)(?=\S)([\s\S]+?)(?<=\S)\1|(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\3|(?<![\w*])([*_])(?=\S)([\s\S]+?)(?<=\S)\5(?![\w*])|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]|(?: {2,}|\\)?\n/g;

/** Bold, italic, code, links and line breaks inside one line of text. */
export function inline(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const match of text.matchAll(TOKEN)) {
    if (match.index > from) parts.push(text.slice(from, match.index));
    const key = match.index;
    if (match[2] !== undefined) {
      parts.push(
        <strong key={key}>
          <em>{inline(match[2])}</em>
        </strong>,
      );
    } else if (match[4] !== undefined) parts.push(<strong key={key}>{inline(match[4])}</strong>);
    else if (match[6] !== undefined) parts.push(<em key={key}>{inline(match[6])}</em>);
    else if (match[7] !== undefined) {
      parts.push(
        <code key={key} className="rounded bg-raised px-1 py-0.5 font-sans font-semibold">
          {match[7]}
        </code>,
      );
    } else if (match[8] !== undefined) {
      const href = match[9]!;
      const safe = /^(https?:|mailto:|#)/i.test(href);
      parts.push(
        safe ? (
          <a key={key} href={href} {...(href.startsWith('#') ? {} : { target: '_blank', rel: 'noreferrer' })} className="text-accent-text underline underline-offset-3">
            {match[8]}
          </a>
        ) : (
          match[8]
        ),
      );
    } else if (match[10] !== undefined) parts.push(<Named key={key} name={match[10].trim()} shown={(match[11] ?? match[10]).trim()} />);
    else parts.push(match[0].length > 1 ? <br key={key} /> : ' ');
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts.length === 1 && typeof parts[0] === 'string' ? parts[0] : parts.map((part, index) => <Fragment key={index}>{part}</Fragment>);
}
