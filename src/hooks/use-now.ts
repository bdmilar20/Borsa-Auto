import { useEffect, useState } from "react";
import { every } from "@/lib/timers";

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => every(intervalMs, () => setNow(Date.now())), [intervalMs]);
  return now;
}
