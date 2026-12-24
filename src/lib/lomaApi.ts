// Talking to Loma's Worker (workers/loma): the chat and file uploads.

import { type Source, cleanSources } from './sources';
import { WorkerError } from './workerError';

export { WorkerError };

// Set VITE_LOMA_API (ending in /) to test against a server on this computer.
export const WORKER_URL: string = import.meta.env.VITE_LOMA_API || 'https://lvts-loma.lomavatatechfiji.workers.dev/';

/** True for the Worker version before file support, which answers every POST with this. */
export const isOldWorker = (err: unknown) => err instanceof WorkerError && err.status === 400 && /No messages provided/.test(err.message);

export interface LomaReply { text: string; /** Loma thinks a person should take this one. */ handoff: boolean; /** Web pages behind the answer. */ sources?: Source[] }

/** Sends the conversation; returns Loma's reply. `web` false: Loma may not search or open links. */
export async function postChat(messages: unknown, knowledge: string, web: boolean, signal?: AbortSignal): Promise<LomaReply> {
  const response = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, knowledge, web }),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new WorkerError(response.status, data?.error?.message ?? `Worker error: ${response.status}`, data?.error?.code);
  const content = data?.content;
  if (Array.isArray(content)) {
    const textBlock = content.find((b: { type: string }) => b.type === 'text');
    if (textBlock?.text) return { text: textBlock.text, handoff: data.handoff === true, sources: cleanSources(data.sources) };
  }
  throw new Error('No text in response');
}

/** Uploads one file (it expires after 24 hours); returns its file id. */
export async function uploadFile(blob: Blob, name: string, type: string): Promise<string> {
  const response = await fetch(`${WORKER_URL}upload`, {
    method: 'POST',
    headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) },
    body: blob,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.file_id !== 'string') {
    throw new WorkerError(response.status, data?.error?.message ?? `Upload failed: ${response.status}`, data?.error?.code);
  }
  return data.file_id;
}
