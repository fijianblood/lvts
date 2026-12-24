import { useEffect, useRef, useState } from 'react';
import { type ChatMessage, WELCOME, findAnswer, uid, LVTS_KNOWLEDGE_SUMMARY } from './lvtsChat';
import { type ApiBlock, type ApiMessage, fitHistory, hasFiles, toTextOnly } from './chatPayload';
import type { Attachment } from './chatFiles';
import { WorkerError, isOldWorker, postChat } from './lomaApi';
import { clearOldLomaMemory } from './lomaMemory';
import { limitMessage } from './workerError';

// ── Claude via Worker ─────────────────────────────────────────────────────────
async function askClaude(history: ApiMessage[]): Promise<string> {
  const fitted = fitHistory(history);
  try {
    return await postChat(fitted, LVTS_KNOWLEDGE_SUMMARY);
  } catch (err) {
    // The Worker before file support refuses anything but plain text ("No messages provided").
    // Send the same conversation as text: text files still work, images and PDFs get a note.
    if (isOldWorker(err) && hasFiles(fitted)) {
      return postChat(toTextOnly(fitted), LVTS_KNOWLEDGE_SUMMARY);
    }
    throw err;
  }
}

// ── Main hook ─────────────────────────────────────────────────────────────────
export function useLvtsChat(autoWelcome: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const hasWelcomed = useRef(false);
  const busy = isTyping || messages.some(m => m.streaming);
  const historyRef = useRef<ApiMessage[]>([]);

  function streamMessage(fullText: string, initialDelay = 0) {
    const id = uid();
    let interval: ReturnType<typeof setInterval> | null = null;
    const timeout = window.setTimeout(() => {
      setIsTyping(false);
      setMessages(prev => [...prev, { id, role: 'bot', text: '', streaming: true }]);
      let i = 0;
      interval = setInterval(() => {
        i += Math.random() < 0.3 ? 2 : 1;
        const chunk = fullText.slice(0, i);
        setMessages(prev => prev.map(m => (m.id === id ? { ...m, text: chunk } : m)));
        if (i >= fullText.length) {
          if (interval) clearInterval(interval);
          setMessages(prev =>
            prev.map(m => (m.id === id ? { ...m, text: fullText, streaming: false } : m))
          );
        }
      }, 18);
    }, initialDelay);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }

  // Chats stay in this page only. Remove what earlier versions saved in the browser.
  useEffect(() => {
    try {
      clearOldLomaMemory(window.localStorage);
    } catch {
      // reading window.localStorage throws when the browser blocks storage
    }
  }, []);

  useEffect(() => {
    if (!autoWelcome) return;
    if (hasWelcomed.current) return;
    hasWelcomed.current = true;
    return streamMessage(WELCOME, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoWelcome]);

  async function handleSend(text: string, attachments: Attachment[] = []) {
    const trimmed = text.trim();
    const files = attachments.filter(a => a.status === 'ready' && a.block);
    if ((!trimmed && !files.length) || busy) return;
    const question = trimmed || (files.length > 1 ? 'Please look at these files.' : 'Please look at this file.');
    setMessages(prev => [...prev, {
      id: uid(), role: 'user', text: trimmed,
      files: files.length ? files.map(f => ({ name: f.name, kind: f.kind, previewUrl: f.previewUrl })) : undefined,
    }]);
    setInput('');
    setIsTyping(true);
    const content: string | ApiBlock[] = files.length
      ? [...files.map(f => f.block as ApiBlock), { type: 'text', text: question }]
      : question;
    historyRef.current.push({ role: 'user', content });
    if (historyRef.current.length > 10) {
      historyRef.current = historyRef.current.slice(-10);
    }
    try {
      const answer = await askClaude(historyRef.current);
      historyRef.current.push({ role: 'assistant', content: answer });
      streamMessage(answer, 0);
    } catch (err) {
      console.warn('Claude unavailable, falling back:', err);
      const limit = limitMessage(err);
      const reply = limit ? `${limit}.` : files.length
        ? (err instanceof WorkerError
            ? `Sorry, I couldn't read that: ${err.message}. You can also send it to LvTS on [WhatsApp](https://wa.me/6797466941).`
            : "Sorry, I couldn't read your file just now. Please try again in a moment, or send it to LvTS on [WhatsApp](https://wa.me/6797466941).")
        : findAnswer(question);
      historyRef.current.push({ role: 'assistant', content: reply });
      streamMessage(reply, 0);
    }
  }

  function resetChat() {
    setMessages([]);
    setInput('');
    setIsTyping(false);
    historyRef.current = [];
    streamMessage(WELCOME, 200);
  }

  return { messages, input, setInput, isTyping, busy, handleSend, resetChat, streamMessage, hasWelcomed };
}
