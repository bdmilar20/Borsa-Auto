import { act, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { vi } from "vitest";
import type { DeviceStore, Owner } from "@/lib/deviceStore";
import { sleep } from "@/lib/timers";
import { renderHook, waitFor } from "@/test/renderHook";
import { allArgsOf, argsOf, type Call, type Reply } from "@/test/supabaseFake";

export class MemoryStorage implements Storage {
  private items = new Map<string, string>();
  private capacity = Infinity;
  private get used() {
    return [...this.items].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  }
  fill() {
    this.capacity = this.used;
  }
  free() {
    this.capacity = Infinity;
  }
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }
  setItem(key: string, value: string) {
    const old = this.items.get(key);
    const freed = old === undefined ? 0 : key.length + old.length;
    if (this.used - freed + key.length + value.length > this.capacity) throw new Error("Quota exceeded");
    this.items.set(key, String(value));
    window.dispatchEvent(new StorageEvent("storage", { key }));
  }
  save(store: DeviceStore, owner: Owner, value: unknown) {
    this.setItem(`borsa.device.${store}.${owner ?? "nobody"}`, JSON.stringify({ owner, value }));
  }
  saved(store: DeviceStore, owner: Owner): unknown {
    return JSON.parse(this.getItem(`borsa.device.${store}.${owner ?? "nobody"}`) ?? "null")?.value ?? null;
  }
}

export function fakeLocks() {
  const last = new Map<string, Promise<unknown>>();
  return {
    request: vi.fn((name: string, run: () => unknown) => {
      const next = (last.get(name) ?? Promise.resolve()).then(run);
      last.set(name, next.catch(() => undefined));
      return next;
    }),
  };
}

export function stubDevice() {
  const storage = new MemoryStorage();
  vi.stubGlobal("localStorage", storage);
  const locks = fakeLocks();
  Object.defineProperty(navigator, "locks", { value: locks, configurable: true });
  return { storage, locks };
}

export const sessionFor = (id: string): Session => ({
  access_token: "test",
  refresh_token: "test",
  expires_in: 3600,
  expires_at: 4102444800,
  token_type: "bearer",
  user: { id, aud: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
});

type Row = Record<string, unknown>;

export const isWrite = (call: Call) => call.ops.some(([op]) => ["upsert", "insert", "update", "delete"].includes(op));

export function accountServer(seed: Record<string, Row[]> = {}) {
  let clock = 0;
  const tables: Record<string, Row[]> = { user_preferences: [], user_watchlists: [], user_garage: [] };
  const stamp = (row: Row): Row => ({ ...row, updated_at: `t${++clock}` });
  for (const [table, rows] of Object.entries(seed)) tables[table] = rows.map(stamp);
  const asRows = (value: unknown): Row[] => JSON.parse(JSON.stringify(Array.isArray(value) ? value : [value]));

  function handle(call: Call): Reply {
    const key = call.table === "user_preferences" ? "user_id" : "id";
    const matches = (row: Row) => allArgsOf(call, "eq").every(([column, value]) => row[String(column)] === value);
    const op = call.ops.find(([name]) => ["upsert", "insert", "update", "delete"].includes(name));
    const table = (tables[call.table] ??= []);
    const found = table.filter(matches);
    if (!op) return { data: argsOf(call, "maybeSingle") ? (found[0] ?? null) : found };
    const [kind, [input, options]] = op;
    let changed: Row[] = [];
    if (kind === "delete") {
      tables[call.table] = table.filter((row) => !matches(row));
      changed = found;
    } else if (kind === "update") {
      changed = found.map((row) => stamp({ ...row, ...asRows(input)[0] }));
      tables[call.table] = table.map((row) => changed.find((next) => next[key] === row[key]) ?? row);
    } else {
      for (const row of asRows(input)) {
        const index = tables[call.table].findIndex((saved) => saved[key] === row[key]);
        if (index !== -1 && kind === "insert") return { error: { code: "23505" } };
        if (index !== -1 && (options as { ignoreDuplicates?: boolean } | undefined)?.ignoreDuplicates) continue;
        const next = stamp({ ...tables[call.table][index], ...row });
        tables[call.table] = index === -1 ? [...tables[call.table], next] : tables[call.table].map((saved, i) => (i === index ? next : saved));
        changed.push(next);
      }
    }
    return { data: argsOf(call, "select") ? changed : null };
  }

  const server = {
    tables,
    handle,
    intercept: (_call: Call): Reply | Promise<Reply> | undefined => undefined,
    respond: (call: Call) => server.intercept(call) ?? handle(call),
    edit(table: string, id: string, change: Row) {
      tables[table] = tables[table].map((row) => (row.id === id || row.user_id === id ? stamp({ ...row, ...change }) : row));
    },
    stars: (userId: string) =>
      tables.user_watchlists.filter((row) => row.user_id === userId && row.name === "Watchlist").map((row) => row.model_slugs),
  };
  return server;
}

export async function openTab<T>(server: Pick<ReturnType<typeof accountServer>, "respond">, first: string | null, load: () => Promise<() => T>) {
  vi.resetModules();
  const { supabaseFake: fake } = await import("@/test/supabaseFake");
  fake.respond(server.respond);
  const { AuthContext } = await import("@/lib/useAuth");
  const use = await load();
  let signIn: (id: string | null) => void = () => {};
  function Account({ children }: { children: ReactNode }) {
    const [id, setId] = useState(first);
    signIn = setId;
    return <AuthContext.Provider value={{ session: id ? sessionFor(id) : null, loading: false }}>{children}</AuthContext.Provider>;
  }
  const view = renderHook(use, (children) => <Account>{children}</Account>);
  const settle = async () => {
    await act(() => sleep(5));
    await waitFor(() => {
      if (view.queryClient.isFetching() + view.queryClient.isMutating() > 0) throw new Error("Still busy");
    });
    await act(() => sleep(5));
  };
  return {
    ...view,
    fake,
    settle,
    switchTo: (id: string | null) => {
      act(() => signIn(id));
      return settle();
    },
  };
}
