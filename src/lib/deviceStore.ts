import { reportError } from "@/lib/reportError";

export type Owner = string | null;
export type DeviceStore = "preferences" | "watchlists" | "garage" | "stars";

const LOCK = "borsa.device";

export const deviceKey = (store: DeviceStore, owner: Owner) => `borsa.device.${store}.${owner ?? "nobody"}`;

export function readDevice(store: DeviceStore, owner: Owner): unknown {
  try {
    const record: unknown = JSON.parse(window.localStorage.getItem(deviceKey(store, owner)) ?? "null");
    const marked = typeof record === "object" && record !== null && "owner" in record && "value" in record;
    return marked && record.owner === owner ? record.value : null;
  } catch {
    return null;
  }
}

const write = (store: DeviceStore, owner: Owner, value: unknown) =>
  value === null
    ? window.localStorage.removeItem(deviceKey(store, owner))
    : window.localStorage.setItem(deviceKey(store, owner), JSON.stringify({ owner, value }));

const hasLocks = () => "locks" in navigator;

export async function updateDevice<T>(store: DeviceStore, owner: Owner, change: (saved: unknown) => T): Promise<T> {
  const run = () => {
    const next = change(readDevice(store, owner));
    write(store, owner, next);
    return next;
  };
  return hasLocks() ? navigator.locks.request(LOCK, run) : run();
}

export async function claimDevice(store: DeviceStore, owner: string, merge: (own: unknown, unowned: unknown) => unknown) {
  if (!hasLocks() || readDevice(store, null) === null) return;
  try {
    await navigator.locks.request(LOCK, () => {
      const unowned = readDevice(store, null);
      if (unowned === null) return;
      const next = merge(readDevice(store, owner), unowned);
      write(store, null, null);
      try {
        write(store, owner, next);
      } catch (error) {
        write(store, null, unowned);
        throw error;
      }
    });
  } catch (error) {
    reportError("device.claim", error);
  }
}
