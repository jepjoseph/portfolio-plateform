export function createReadSession() {
  let scope = null, controller = new AbortController(), pending = new Map();
  function setScope(next) {
    if (next === scope) return;
    controller.abort(); controller = new AbortController(); pending = new Map(); scope = next;
  }
  async function read(key, run, signal) {
    const session = controller, map = pending;
    const combined = signal ? AbortSignal.any([signal, session.signal]) : session.signal;
    combined.throwIfAborted();
    // Caller-owned cancellation must not cancel another caller's operation.
    if (!scope || signal || key === null) {
      const result = await run(combined); combined.throwIfAborted(); return result;
    }
    if (!map.has(key)) {
      const task = Promise.resolve().then(() => { combined.throwIfAborted(); return run(combined); });
      map.set(key, task);
      const cleanup = () => { if (map.get(key) === task) map.delete(key); };
      task.then(cleanup, cleanup);
    }
    const result = await map.get(key); combined.throwIfAborted(); return structuredClone(result);
  }
  async function guard(run, signal) {
    const session = controller;
    const combined = signal ? AbortSignal.any([signal, session.signal]) : session.signal;
    combined.throwIfAborted();
    try { const result = await run(combined); combined.throwIfAborted(); return result; }
    catch (error) { combined.throwIfAborted(); throw error; }
  }
  return {setScope, read, guard, epoch: () => controller, token: () => scope ? controller : null, invalidate: () => { pending = new Map(); }};
}
export const readSession = createReadSession();
