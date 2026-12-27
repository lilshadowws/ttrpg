/** The data files are read as text, so that the compiler does not have to work out the type of half a million characters. */
export function rows<T>(json: string): T[] {
  return JSON.parse(json) as T[];
}
