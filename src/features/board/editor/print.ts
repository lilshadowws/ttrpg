/** The map as a picture, and on paper at the size of real miniatures: one square is one inch. */
import { fileName, saveFile } from '@/core/files';
import { assets } from '@/core/storage';
import { drawMap, mapCanvas } from '../library/map2d';
import type { Board } from '../model/types';

/** Fits on A4 as well as on Letter. */
const ACROSS = 7;
const DOWN = 10;
const INCH = 150;

async function pictureOf(board: Board): Promise<ImageBitmap | null> {
  const blob = board.backdrop && (await assets.get(board.backdrop.imageId));
  return blob ? createImageBitmap(blob).catch(() => null) : null;
}

const blobOf = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The map could not be drawn.'))), 'image/png'));

export async function saveMap(board: Board, secrets: boolean): Promise<void> {
  const picture = await pictureOf(board);
  // Browsers refuse canvases that are larger than this.
  const scale = Math.min(100, Math.floor(7000 / Math.max(board.width, board.depth)));
  const canvas = mapCanvas(board, { scale, grid: board.grid.visible, secrets, picture });
  picture?.close();
  saveFile(await blobOf(canvas), fileName(secrets ? `${board.name} with notes` : board.name, 'png'));
}

export const sheetsOf = (board: Pick<Board, 'width' | 'depth'>) => Math.ceil(board.width / ACROSS) * Math.ceil(board.depth / DOWN);

/** Opens the print dialog with the map, spread over as many sheets as it takes. */
export async function printMap(board: Board, plain: boolean): Promise<void> {
  const picture = await pictureOf(board);
  const urls: string[] = [];
  const pages: HTMLElement[] = [];
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
  frame.title = 'Map to print';
  document.body.append(frame);
  const page = frame.contentDocument!;
  const away = () => {
    frame.remove();
    for (const url of urls) URL.revokeObjectURL(url);
  };
  try {
    const canvas = document.createElement('canvas');
    let sheet = 0;
    for (let z = 0; z < board.depth; z += DOWN)
      for (let x = 0; x < board.width; x += ACROSS) {
        const width = Math.min(ACROSS, board.width - x);
        const depth = Math.min(DOWN, board.depth - z);
        canvas.width = width * INCH;
        canvas.height = depth * INCH;
        const ctx = canvas.getContext('2d')!;
        ctx.translate(-x * INCH, -z * INCH);
        drawMap(ctx, board, { scale: INCH, grid: true, plain, picture });
        const url = URL.createObjectURL(await blobOf(canvas));
        urls.push(url);
        const holder = page.createElement('section');
        const image = page.createElement('img');
        image.src = url;
        image.style.cssText = `width:${width}in;height:${depth}in;display:block`;
        const note = page.createElement('p');
        note.textContent = `${board.name}, sheet ${++sheet}: row ${z / DOWN + 1}, column ${x / ACROSS + 1}`;
        holder.append(image, note);
        pages.push(holder);
      }
    page.title = board.name;
    const style = page.createElement('style');
    style.textContent = '@page{margin:.4in}body{margin:0;font:9pt sans-serif;color:#555}section{break-after:page}section:last-child{break-after:auto}p{margin:3pt 0 0}img{print-color-adjust:exact;-webkit-print-color-adjust:exact}';
    page.head.append(style);
    page.body.append(...pages);
    await Promise.all([...page.images].map((image) => image.decode()));
    const view = frame.contentWindow!;
    view.addEventListener('afterprint', () => setTimeout(away, 500));
    view.focus();
    view.print();
  } catch (error) {
    away();
    throw error;
  } finally {
    picture?.close();
  }
}
