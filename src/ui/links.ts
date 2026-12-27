import { createContext, type ReactNode } from 'react';

/** What `[[Name]]` turns into. Without one of these around it, only the name is shown. */
export type NameLink = (name: string, shown: string) => ReactNode;

export const NameLinkContext = createContext<NameLink | null>(null);
