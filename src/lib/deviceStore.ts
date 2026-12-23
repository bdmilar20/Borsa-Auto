import { reportError } from "@/lib/reportError";

export type Owner = string | null;
export type DeviceStore = "preferences" | "watchlists" | "garage" | "stars" | "watchlists.conflict" | "garage.conflict";

const LOCK = "borsa.device";

export const deviceKey = (store: DeviceStore, owner: Owner) => `borsa.device.${store}.${owner ?? "nobody"}`;

function readRecord(store: DeviceStore, owner: Owner) {
  try {
    const record: unknown = JSON.parse(window.localStorage.getItem(deviceKey(store, owner)) ?? "null");
    const marked = typeof record === "object" && record !== null && "owner" in record && "value" in record;
    return marked ? record : null;
  } catch {
    return null;
  }
}

export function readDevice(store: DeviceStore, owner: Owner): unknown {
  const record = readRecord(store, owner);
  return record?.owner === owner ? record.value : null;
}

const write = (store: DeviceStore, owner: Owner, value: unknown) =>
  value === null
    ? window.localStorage.removeItem(deviceKey(store, owner))
    : window.localStorage.setItem(deviceKey(store, owner), JSON.stringify({ owner, value }));

function finishClaim(store: DeviceStore, record: { owner: unknown; value: unknown } | null) {
  if (typeof record?.owner !== "string" || !("claim" in record) || record.claim !== true) return;
  write(store, record.owner, record.value);
  write(store, null, null);
}

export async function updateDevice<T>(store: DeviceStore, owner: Owner, change: (saved: unknown) => T): Promise<T> {
  const run = () => {
    finishClaim(store, readRecord(store, null));
    const next = change(readDevice(store, owner));
    write(store, owner, next);
    return next;
  };
  return navigator.locks ? navigator.locks.request(LOCK, run) : run();
}

export async function claimDevice(store: DeviceStore, owner: string, merge: (own: unknown, unowned: unknown) => unknown) {
  if (!navigator.locks || !readRecord(store, null)) return;
  try {
    await navigator.locks.request(LOCK, () => {
      const record = readRecord(store, null);
      if (record?.owner !== null) return finishClaim(store, record);
      const value = merge(readDevice(store, owner), record.value);
      const claim = { owner, value, claim: true };
      window.localStorage.setItem(deviceKey(store, null), JSON.stringify(claim));
      finishClaim(store, claim);
    });
  } catch (error) {
    reportError("device.claim", error);
  }
}
