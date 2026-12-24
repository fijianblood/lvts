// Problems Loma's Worker explains (workers/loma). Kept apart from lomaApi.ts so
// tests/site/workerError.test.ts can check it on its own.

/** A problem the Worker explained (for example a file Claude couldn't read). Shown to the visitor. */
export class WorkerError extends Error {
  status: number;
  /** Set for problems the site treats specially, such as 'daily_limit'. */
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** The Worker's message when today's limit is reached; null for any other problem. */
export function limitMessage(err: unknown): string | null {
  return err instanceof WorkerError && err.code === 'daily_limit' ? err.message : null;
}

/** Turns an upload problem into words for the visitor. */
export function uploadProblem(err: unknown, name: string): string {
  const limit = limitMessage(err);
  if (limit) return `${limit}.`;
  if (err instanceof WorkerError) return `${name}: ${err.message}.`;
  return `${name} couldn't be uploaded. Check your connection and try again.`;
}
