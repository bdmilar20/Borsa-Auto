
export interface Call {
  table: string;
  ops: [string, unknown[]][];
}

export interface Reply {
  data?: unknown;
  error?: unknown;
  count?: number | null;
}

type Responder = (call: Call) => Reply | Promise<Reply>;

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
  let signedIn: string | null = null;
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
      auth: { getSession: async () => ({ data: { session: signedIn ? { user: { id: signedIn } } : null }, error: null }) },
      from: (table: string) => start(table),
      rpc: (name: string, args?: unknown) => {
        const b = start(`rpc:${name}`) as { args: (a: unknown) => unknown };
        return b.args(args);
      },
    },
    signIn(id: string | null) {
      signedIn = id;
    },
    respond(fn: Responder) {
      responder = fn;
    },
    reset() {
      signedIn = null;
      calls.length = 0;
      responder = () => ({ data: [] });
    },
    callsTo(table: string) {
      return calls.filter((c) => c.table === table);
    },
  };
}

const holder = globalThis as { __supabaseFake?: ReturnType<typeof createSupabaseFake> };
export const supabaseFake = (holder.__supabaseFake ??= createSupabaseFake());

export const argsOf = (call: Call, name: string): unknown[] | undefined => call.ops.find(([n]) => n === name)?.[1];

export const allArgsOf = (call: Call, name: string): unknown[][] =>
  call.ops.filter(([n]) => n === name).map(([, a]) => a);

export const rangeOf = (call: Call): [number, number] => (argsOf(call, "range") ?? [0, 0]) as [number, number];
