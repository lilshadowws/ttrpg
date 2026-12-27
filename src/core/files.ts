import { create } from 'zustand';
import { BACKUP_EXTENSION, writeBackup, type RecordRef } from './storage/backup';

/** Hands a file to the browser's download. */
export function saveFile(content: Blob | string, name: string, type = 'application/json') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers read the address a moment later.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Turns "Mira Oakenfold" into a name that every system can save. */
export function fileName(name: string, extension: string): string {
  const safe = name
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 80);
  return `${safe || 'Tabletop'}.${extension}`;
}

/** Saves records with their pictures as one file, which `openFile` or dropping it on the app brings back. */
export async function exportRecords(refs: readonly RecordRef[], name: string): Promise<void> {
  saveFile(await writeBackup(refs), fileName(name, BACKUP_EXTENSION));
}

/** Asks the person for a file. null when they change their mind. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/** The file that waits to be looked at. The app shows what is in it and asks before anything is saved. */
export const useIncomingFile = create<{ file: File | null }>(() => ({ file: null }));

export function openFile(file: File) {
  useIncomingFile.setState({ file });
}

/** What the app can open: its own files and content packs. */
export const OPENABLE = `.${BACKUP_EXTENSION},.json,application/json`;
