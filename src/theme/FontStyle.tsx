import { createContext, type ReactNode, useContext } from 'react';
import type { FontStyle } from './theme';

const FontStyleContext = createContext<FontStyle>('elegant');

/** Supplies the business's chosen font style to every heading. */
export function FontStyleProvider({ value, children }: { value: FontStyle; children: ReactNode }) {
  return <FontStyleContext.Provider value={value}>{children}</FontStyleContext.Provider>;
}

export function useFontStyle(): FontStyle {
  return useContext(FontStyleContext);
}
