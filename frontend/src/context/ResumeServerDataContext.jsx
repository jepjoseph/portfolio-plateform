import {moduleSync} from "../services/moduleSync.mjs";
import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useAuth } from "./AuthContext.jsx";
import { listResumes } from "../services/Resume/resumeService.js";
const Context = createContext(null);
// Session-scoped shared server collection.
export function ResumeServerDataProvider({ children }) {
  const { isAuthenticated, user, session } = useAuth();
  const scope = isAuthenticated && user?.id && session?.id ? `${user.id}:${session.id}` : "";
  return <ScopedProvider key={scope} enabled={Boolean(scope)}>{children}</ScopedProvider>;
}
function ScopedProvider({ children, enabled }) {
  const [state, setState] = useState({ resumes: [], loading: enabled, error: null });
  const pending = useRef(null);
  const refresh = useCallback(async ({signal} = {}) => {
    if (!enabled) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const revision = moduleSync.revision("resume");
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    signal?.addEventListener("abort", abort, {once:true});
    setState(s => ({...s, loading: true, error: null}));
    try {
      const resumes = await listResumes({signal: controller.signal});
      if (!Array.isArray(resumes)) throw new Error("Invalid Resume list.");
      if (!controller.signal.aborted && revision === moduleSync.revision("resume")) setState({resumes, loading: false, error: null});
    } catch (error) {
      if (!controller.signal.aborted && revision === moduleSync.revision("resume")) setState(s => ({...s, loading: false, error}));
      throw error;
    } finally { signal?.removeEventListener("abort", abort); if (pending.current === controller && !controller.signal.aborted) setState(s => ({...s, loading: false})); }
  }, [enabled]);
  useEffect(() => () => pending.current?.abort(), []);
  return <Context.Provider value={{...state, refresh}}>{children}</Context.Provider>;
}
export function useResumeServerData() {
  const value = useContext(Context);
  if (!value) throw new Error("ResumeServerDataProvider is required.");
  return value;
}
