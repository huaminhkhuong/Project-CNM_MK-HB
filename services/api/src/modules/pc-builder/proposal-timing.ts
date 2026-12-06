import { clearTimeout, setTimeout } from "node:timers";

export const PROPOSAL_RESPONSE_MS = 9_500;

/** Wait until the shared proposal deadline without holding the response for a slow dependency. */
export async function beforeProposalDeadline<T>(work: Promise<T>, deadline: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | number | undefined;
  try {
    const result = await Promise.race([
      work,
      new Promise<undefined>(resolve => {
        timer = setTimeout(() => resolve(undefined), Math.max(0, Math.ceil(deadline - performance.now())));
      })
    ]);
    // An I/O callback can settle before the timer after a busy event-loop turn.
    return performance.now() < deadline ? result : undefined;
  } finally {
    clearTimeout(timer);
  }
}
