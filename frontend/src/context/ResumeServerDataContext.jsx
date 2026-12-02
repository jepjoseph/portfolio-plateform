import { createContext, useContext, useEffect, useState, useCallback, useRef } from "react";
import { useAuth } from "./AuthContext.jsx";
import { listResumes } from "../services/Resume/resumeService.js";
const Context = createContext(null);
// Mount only within authenticated Resume routes, not globally.
export function ResumeServerDataProvider({ children }) {
  const { isAuthenticated, user, session } = useAuth();
  const scope = isAuthenticated && user?.id && session?.id ? `${user.id}:${session.id}` : "";
  return <ScopedProvider key={scope} enabled={Boolean(scope)}>{children}</ScopedProvider>;
}
function ScopedProvider({ children, enabled }) {
  const [state, setState] = useState({ resumes: [], loading: false, error: null });
  const pending = useRef(null);
  const refresh = useCallback(async () => {
    if (!enabled) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setState(s => ({...s, loading: true, error: null}));
    try {
      const resumes = await listResumes({signal: controller.signal});
      if (!Array.isArray(resumes)) throw new Error("Invalid Resume list.");
      if (!controller.signal.aborted) setState({resumes, loading: false, error: null});
    } catch (error) {
      if (!controller.signal.aborted) setState(s => ({...s, loading: false, error}));
    }
  }, [enabled]);
  useEffect(() => { void refresh(); return () => pending.current?.abort(); }, [refresh]);
  return <Context.Provider value={{...state, refresh}}>{children}</Context.Provider>;
}
export function useResumeServerData() {
  const value = useContext(Context);
  if (!value) throw new Error("ResumeServerDataProvider is required.");
  return value;
}