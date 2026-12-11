/**
 * A stand-in for the shared Supabase client in unit tests of the query modules.
 *
 * Every builder method (`select`, `eq`, `range`, ...) is recorded on the call
 * and returns the same builder; awaiting it asks the test's responder for the
 * reply, so a responder can answer by table and by what was asked for (the
 * page in `range`, a filter in `eq`). Use it from a test file with:
 *
 *   vi.mock("@/integrations/supabase/client", async () =>
 *     ({ supabase: (await import("@/test/supabaseFake")).supabaseFake.client }));
 */

export interface Call {
  /** Table or view name; for an RPC, `rpc:<name>`. */
  table: string;
  ops: [string, unknown[]][];
}

export interface Reply {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

type Responder = (call: Call) => Reply;

function builder(call: Call, respond: () => Responder): unknown {
  const proxy: unknown = new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") {
          return (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
            Promise.resolve()
              .then(() => respond()(call))
              .then((r) => ({ data: r.data ?? null, error: r.error ?? null, count: r.count ?? null }))
              .then(resolve, reject);
        }
        return (...args: unknown[]) => {
          call.ops.push([String(prop), args]);
          return proxy;
        };
      },
    },
  );
  return proxy;
}

function createSupabaseFake() {
  const calls: Call[] = [];
  let responder: Responder = () => ({ data: [] });
  const start = (table: string) => {
    const call: Call = { table, ops: [] };
    calls.push(call);
    return builder(call, () => responder);
  };
  return {
    calls,
    client: {
      from: (table: string) => start(table),
      rpc: (name: string, args?: unknown) => {
        const b = start(`rpc:${name}`) as { args: (a: unknown) => unknown };
        return b.args(args);
      },
    },
    /** Answer every awaited query with `fn(call)`. */
    respond(fn: Responder) {
      responder = fn;
    },
    reset() {
      calls.length = 0;
      responder = () => ({ data: [] });
    },
    /** The calls made to one table, in order. */
    callsTo(table: string) {
      return calls.filter((c) => c.table === table);
    },
  };
}

// One instance per test file even across `vi.resetModules()`, so the mocked
// client and the test always talk to the same fake.
const holder = globalThis as { __supabaseFake?: ReturnType<typeof createSupabaseFake> };
export const supabaseFake = (holder.__supabaseFake ??= createSupabaseFake());

/** The arguments of the first `name` operation on a call, or undefined. */
export const argsOf = (call: Call, name: string): unknown[] | undefined => call.ops.find(([n]) => n === name)?.[1];

/** Every `name` operation on a call, as argument lists. */
export const allArgsOf = (call: Call, name: string): unknown[][] =>
  call.ops.filter(([n]) => n === name).map(([, a]) => a);

/** The `[from, to]` of a call's `range`, for paged reads. */
export const rangeOf = (call: Call): [number, number] => (argsOf(call, "range") ?? [0, 0]) as [number, number];
