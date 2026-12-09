import { useEffect, useRef } from 'react';
export function useMountedRef() {
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  return alive;
}
