import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";

export function useConsumeSearchParam(key: string, onConsume: (value: string) => void) {
  const [params, setParams] = useSearchParams();
  const onConsumeRef = useRef(onConsume);
  onConsumeRef.current = onConsume;
  const value = params.get(key);

  useEffect(() => {
    if (!value) return;
    onConsumeRef.current(value);
    const next = new URLSearchParams(params);
    next.delete(key);
    setParams(next, { replace: true });
  }, [key, params, setParams, value]);
}
