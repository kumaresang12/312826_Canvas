import { createContext, useContext } from 'react';

interface LegacyChromeContextValue {
  hideLegacyChrome: boolean;
}

const LegacyChromeContext = createContext<LegacyChromeContextValue>({
  hideLegacyChrome: false,
});

export const LegacyChromeProvider = LegacyChromeContext.Provider;
export const useLegacyChromeContext = () => useContext(LegacyChromeContext);
