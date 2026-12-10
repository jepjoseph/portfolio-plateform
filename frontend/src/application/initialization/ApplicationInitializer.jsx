import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { createCoordinator, sessionScope } from './core.mjs';
const InitializationContext = createContext(null);
// Providers will supply real adapters in the next integration stage.
const EMPTY_MODULES = Object.freeze([]);
export function ApplicationInitializer({children, modules = EMPTY_MODULES}) {
  const scope = sessionScope(useAuth());
  const coordinator = useMemo(()=>createCoordinator(modules),[modules]);
  useEffect(()=>{ coordinator.start(scope); return ()=>coordinator.stop(); },[coordinator,scope]);
  const snapshot = useSyncExternalStore(coordinator.subscribe,coordinator.getSnapshot,coordinator.getSnapshot);
  const value = snapshot.scope === scope ? snapshot : {scope,modules:{}};
  return <InitializationContext.Provider value={{...value,retry:coordinator.retry}}>{children}</InitializationContext.Provider>;
}
export function useInitialization(){return useContext(InitializationContext);}
