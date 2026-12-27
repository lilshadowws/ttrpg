/** Puts blocks of known height one after the other into columns, and columns onto pages. */

export interface Measured {
  key: string;
  height: number;
  /** A heading never stands alone at the foot of a column. */
  withNext?: boolean;
  /** Starts a new page. */
  fresh?: boolean;
}

export interface FlowRoom {
  /** Height of the columns on the first page, which may have a header, and on all others. */
  first: number;
  rest: number;
  columns: number;
  gap: number;
}

export function paginate(blocks: readonly Measured[], room: FlowRoom): string[][][] {
  const pages: string[][][] = [];
  let column: string[] = [];
  let used = 0;
  const open = () => pages[pages.length - 1];
  const height = () => (pages.length <= 1 ? room.first : room.rest);
  const nextColumn = () => {
    let page = open();
    if (!page || page.length === room.columns) {
      page = [];
      pages.push(page);
    }
    column = [];
    used = 0;
    page.push(column);
  };
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i]!;
    // A heading and everything glued to it must fit together with the first lines of what follows.
    let together = block.height;
    for (let j = i; blocks[j]?.withNext && blocks[j + 1]; j++) together += room.gap + blocks[j + 1]!.height;
    if (!open() || block.fresh) {
      if (block.fresh && open()) pages.push([]);
      nextColumn();
    } else if (used > 0 && used + room.gap + Math.min(together, room.rest) > height()) nextColumn();
    column.push(block.key);
    used += (used > 0 ? room.gap : 0) + block.height;
  }
  return pages;
}

/** Cuts a long rules text into pieces that may be spread over columns. Lists and tables stay whole. */
export function pieces(text: string): string[] {
  const out: string[] = [];
  let block: string[] = [];
  let kind: 'text' | 'list' | 'table' | null = null;
  const close = () => {
    if (block.length) out.push(block.join('\n'));
    block = [];
    kind = null;
  };
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!line.trim()) {
      close();
      continue;
    }
    const now = /^\s*\|/.test(line) ? 'table' : /^\s*(?:[-*•]|\d+[.)])\s/.test(line) ? 'list' : 'text';
    if (kind && kind !== now && !(kind === 'list' && /^\s{2,}/.test(line)) && now === 'table') close();
    kind = now;
    block.push(line);
  }
  close();
  return out;
}
