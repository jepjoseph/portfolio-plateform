const transient = new Set([408, 429, 502, 503, 504]);
export function retryDelay(error, attempt, now = Date.now()) {
  if (!transient.has(error?.status) && error?.code !== 'API_NETWORK_ERROR' && error?.code !== 'API_REQUEST_TIMEOUT') return null;
  const raw = error.retryAfter;
  if (raw != null && String(raw).trim() !== '') {
    const seconds = Number(raw);
    const ms = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(raw) - now;
    if (Number.isFinite(ms) && ms >= 0) return Math.max(500 * 2 ** attempt, ms);
  }
  return 500 * 2 ** attempt;
}
function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(signal.reason); return; }
    const cleanup = () => signal?.removeEventListener('abort', abort);
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    function abort() { clearTimeout(timer); cleanup(); reject(signal.reason); }
    signal?.addEventListener('abort', abort, {once:true});
  });
}
export async function recoverRead(run, {signal, timeoutMs=30000, now=Date.now, sleep=wait}={}) {
  const deadline = now() + timeoutMs;
  for (let attempt=0; attempt<3; attempt++) {
    signal?.throwIfAborted();
    try { return await run(Math.max(1, deadline-now())); }
    catch (error) {
      if (signal?.aborted || attempt===2) throw error;
      const delay=retryDelay(error, attempt, now());
      if (delay===null || delay>=deadline-now()) throw error;
      await sleep(delay, signal);
      if (now()>=deadline) throw error;
    }
  }
}
