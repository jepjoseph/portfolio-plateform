const routes = {profile: ["profile"], projects: ["project"], experiences: ["experience"], educations: ["education"], skills: ["skill"], certifications: ["certification", "training"], trainings: ["training", "certification"], resumes: ["resume"], portfolios: ["portfolio"]};
export function affectedModules(method, path) {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(method)) return [];
  const key = path.split(/[/?]/)[1];
  return Object.hasOwn(routes,key) ? routes[key] : [];
}
export function createModuleSync() {
  const listeners = new Set();
  const revisions = new Map();
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    revision(id) { return revisions.get(id) ?? 0; },
    publish(ids) { for (const id of ids) revisions.set(id, (revisions.get(id) ?? 0) + 1); for (const listener of listeners) { try { listener(ids); } catch (error) { console.error("Module synchronization notification failed", error); } } }
  };
}
export const moduleSync = createModuleSync();
export function bindModuleSync(bus, modules, isCurrent, delay = 350) {
  const dirty = new Set(); let timer, running = false, stopped = false;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(flush, delay); };
  async function flush() {
    if (stopped || running || !isCurrent()) return;
    running = true;
    const ids = [...dirty]; dirty.clear();
    try {
      await Promise.allSettled(modules.filter(m => ids.includes(m.id)).map(m => Promise.resolve().then(() => {
        if (!stopped && isCurrent()) return m.initialize({});
      })));
    } finally { running = false; if (!stopped && dirty.size) schedule(); }
  }
  const unsubscribe = bus.subscribe(ids => { if (!stopped && isCurrent()) { ids.forEach(id => dirty.add(id)); schedule(); } });
  return () => { stopped = true; clearTimeout(timer); dirty.clear(); unsubscribe(); };
}
