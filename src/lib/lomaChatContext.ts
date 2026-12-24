import { createContext, useContext } from 'react';
import type { useLvtsChat } from './useLvtsChat';

export type LomaChat = ReturnType<typeof useLvtsChat>;
export const LomaChatContext = createContext<LomaChat | null>(null);

/** The one conversation with Loma, shared by the chat window and the Loma page. */
export function useLomaChat(): LomaChat {
  const chat = useContext(LomaChatContext);
  if (!chat) throw new Error('useLomaChat needs LomaChatProvider around it');
  return chat;
}
