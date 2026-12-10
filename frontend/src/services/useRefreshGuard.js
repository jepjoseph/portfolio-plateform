import {useEffect, useRef} from "react";
import {createRefreshGuard} from "./refreshGuard.mjs";
import {moduleSync} from "./moduleSync.mjs";
export function useRefreshGuard(id) {
  const ref = useRef(null);
  if (!ref.current) ref.current = createRefreshGuard(() => moduleSync.revision(id));
  useEffect(() => () => ref.current.invalidate(), []);
  return ref.current;
}
