export function after(ms: number, fn: () => void): () => void {
  const id = setTimeout(fn, ms);
  return () => clearTimeout(id);
}

export function every(ms: number, fn: () => void): () => void {
  const id = setInterval(fn, ms);
  return () => clearInterval(id);
}

export function nextFrame(fn: () => void): () => void {
  const id = requestAnimationFrame(() => fn());
  return () => cancelAnimationFrame(id);
}

export function eachFrame(fn: () => void): () => void {
  let id = 0;
  let cancelled = false;
  const tick = () => {
    if (cancelled) return;
    fn();
    if (!cancelled) id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => {
    cancelled = true;
    cancelAnimationFrame(id);
  };
}

export function whenIdle(fn: () => void, fallbackMs: number): () => void {
  if (typeof requestIdleCallback === "function") {
    const id = requestIdleCallback(() => fn());
    return () => cancelIdleCallback(id);
  }
  return after(fallbackMs, fn);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
