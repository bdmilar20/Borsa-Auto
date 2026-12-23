export interface Visit {
  ended: boolean;
}

let visit: Visit = { ended: false };
let leaving: Promise<unknown> = Promise.resolve();

export const currentVisit = () => visit;

export async function waitForVisit(started: Visit) {
  await leaving;
  if (started.ended) throw new Error("Save discarded at sign-out");
}

export function holdSaves<T extends { error: unknown }>(signOut: () => Promise<T>): Promise<T> {
  const attempt = signOut().then((result) => {
    if (!result.error) {
      visit.ended = true;
      visit = { ended: false };
    }
    return result;
  });
  leaving = attempt.catch(() => undefined);
  return attempt;
}
