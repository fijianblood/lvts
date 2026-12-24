import type { ReactNode } from 'react';
import { LomaChatContext } from '../lib/lomaChatContext';
import { useLvtsChat } from '../lib/useLvtsChat';

export default function LomaChatProvider({ children }: { children: ReactNode }) {
  return <LomaChatContext.Provider value={useLvtsChat()}>{children}</LomaChatContext.Provider>;
}
