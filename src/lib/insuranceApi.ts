// Talking to insurance Loma (workers/loma/src/insurance.ts). The brochure facts and the rules
// stay on the server; the page only sends the conversation.
import { WORKER_URL } from './lomaApi';
import { WorkerError } from './workerError';

export interface InsuranceSource { id: string; name: string; edition: string; url: string }
export interface InsuranceReply { text: string; sources: InsuranceSource[] }
export interface Turn { role: 'user' | 'assistant'; content: string }

export async function askInsurance(messages: Turn[], signal?: AbortSignal): Promise<InsuranceReply> {
  const response = await fetch(`${WORKER_URL}insurance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: messages.slice(-11) }),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || typeof data?.text !== 'string') {
    throw new WorkerError(response.status, data?.error?.message ?? `Worker error: ${response.status}`, data?.error?.code);
  }
  return { text: data.text, sources: Array.isArray(data.sources) ? data.sources : [] };
}
