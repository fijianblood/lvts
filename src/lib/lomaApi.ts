// Talking to Loma's Worker (workers/loma): the chat and file uploads.

// Set VITE_LOMA_API (ending in /) to test against a server on this computer.
export const WORKER_URL: string = import.meta.env.VITE_LOMA_API || 'https://lvts-loma.lomavatatechfiji.workers.dev/';

/** A problem the Worker explained (for example a file Claude couldn't read). Shown to the visitor. */
export class WorkerError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** True for the Worker version before file support, which answers every POST with this. */
export const isOldWorker = (err: unknown) => err instanceof WorkerError && err.status === 400 && /No messages provided/.test(err.message);

export interface LomaReply { text: string; /** Loma thinks a person should take this one. */ handoff: boolean }

/** Sends the conversation; returns Loma's reply. */
export async function postChat(messages: unknown, knowledge: string, signal?: AbortSignal): Promise<LomaReply> {
  const response = await fetch(WORKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, knowledge }),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new WorkerError(response.status, data?.error?.message ?? `Worker error: ${response.status}`);
  const content = data?.content;
  if (Array.isArray(content)) {
    const textBlock = content.find((b: { type: string }) => b.type === 'text');
    if (textBlock?.text) return { text: textBlock.text, handoff: data.handoff === true };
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
    throw new WorkerError(response.status, data?.error?.message ?? `Upload failed: ${response.status}`);
  }
  return data.file_id;
}
