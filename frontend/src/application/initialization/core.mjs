export function createRegistry(definitions) {
  const map = new Map();
  for (const item of definitions) {
    if (!item.id || map.has(item.id) || typeof item.initialize !== 'function') throw new Error('Invalid or duplicate module');
    map.set(item.id, Object.freeze({...item, dependencies: Object.freeze([...(item.dependencies ?? [])])}));
  }
  const visit = (id, trail = []) => {
    if (!map.has(id)) throw new Error(`Unknown dependency: ${id}`);
    if (trail.includes(id)) throw new Error(`Dependency cycle: ${id}`);
    for (const dep of map.get(id).dependencies) visit(dep, [...trail,id]);
  };
  for (const id of map.keys()) visit(id);
  return Object.freeze([...map.values()]);
}
export function sessionScope(auth) {
  return auth?.status === 'authenticated' && auth.user?.id && auth.session?.id
    ? JSON.stringify([auth.user.id, auth.session.id]) : null;
}
export function createCoordinator(definitions, { concurrency = 4, timeoutMs = 30000 } = {}) {
  const modules = createRegistry(definitions);
  if (!Number.isInteger(concurrency) || concurrency < 1 || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('Invalid scheduling options');
  let current = null;
  let snapshot = Object.freeze({scope:null, modules:Object.freeze({})});
  const listeners = new Set();
  function publish(run) {
    if (current !== run) return;
    snapshot = Object.freeze({scope:run?.scope ?? null, modules:Object.freeze({...run?.states})});
    for (const listener of listeners) listener();
  }
  function stop() {
    const old = current; current = null;
    old?.controller.abort(); publish(null);
  }
  function start(scope) {
    if (!scope) { stop(); return Promise.resolve(); }
    if (current?.scope === scope) return current.promise;
    stop();
    const run = {scope, controller:new AbortController(), states:Object.fromEntries(modules.map(m=>[m.id,'pending']))};
    current = run;
    async function execute(m) {
      const controller = new AbortController();
      const abort = () => controller.abort();
      run.controller.signal.addEventListener('abort',abort,{once:true});
      let timer, cancel;
      try {
        const interrupted = new Promise((_,reject)=>{
          cancel=()=>reject(new Error('Initialization canceled'));
          controller.signal.addEventListener('abort',cancel,{once:true});
          timer=setTimeout(()=>controller.abort(),timeoutMs);
        });
        await Promise.race([interrupted, Promise.resolve().then(()=>{
          if (controller.signal.aborted || current !== run) throw new Error('Obsolete session');
          return m.initialize({scope,signal:controller.signal,isCurrent:()=>current===run&&!controller.signal.aborted});
        })]);
        if(current===run) run.states[m.id]='ready';
      } catch { if(current===run) run.states[m.id]='error'; }
      finally { clearTimeout(timer); controller.signal.removeEventListener('abort',cancel); run.controller.signal.removeEventListener('abort',abort); publish(run); }
    }
    async function schedule() {
      const active = new Set();
      while(current===run) {
        for(const m of modules) if(run.states[m.id]==='pending' && m.dependencies.some(d=>['error','blocked'].includes(run.states[d]))) run.states[m.id]='blocked';
        const eligible=modules.filter(m=>run.states[m.id]==='pending' && m.dependencies.every(d=>run.states[d]==='ready')).sort((a,b)=>(a.priority??1)-(b.priority??1));
        for(const m of eligible.slice(0,Math.max(0,concurrency-active.size))) {
          run.states[m.id]='loading';
          const task=execute(m); active.add(task); task.then(()=>active.delete(task));
        }
        publish(run);
        if(!active.size) {
          if(Object.values(run.states).includes('pending')) continue;
          break;
        }
        await Promise.race(active);
      }
    }
    run.schedule = schedule;
    run.promise=Promise.resolve().then(schedule).finally(()=>{run.running=false;}); run.running=true; publish(run); return run.promise;
  }
  function retry(id) {
    const run=current;
    if (!run) return Promise.resolve();
    if (run.running) return run.promise;
    if (!['error','blocked'].includes(run.states[id])) return Promise.resolve();
    const selected=new Set([id]);
    function ancestors(key) {
      for(const dep of modules.find(m=>m.id===key).dependencies) {
        if (['error','blocked'].includes(run.states[dep]) && !selected.has(dep)) { selected.add(dep); ancestors(dep); }
      }
    }
    ancestors(id);
    let changed=true;
    while(changed) { changed=false; for(const m of modules) if(run.states[m.id]==='blocked' && !selected.has(m.id) && m.dependencies.some(d=>selected.has(d))) {selected.add(m.id); ancestors(m.id); changed=true;} }
    for(const key of selected) run.states[key]='pending';
    run.running=true;
    run.promise=Promise.resolve().then(run.schedule).finally(()=>{run.running=false;});
    publish(run); return run.promise;
  }
  return {start,stop,retry,getSnapshot:()=>snapshot,subscribe(listener){listeners.add(listener);return ()=>listeners.delete(listener);}};
}
