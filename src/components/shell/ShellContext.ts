import { createContext, useContext } from 'react';

/** Tells pages whether the phone tab bar sits below them, so the bottom safe area is not added twice. */
export const ShellContext = createContext<{ tabBar: boolean }>({ tabBar: false });
export const useShell = () => useContext(ShellContext);
