import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUESTION_TITLES } from "@/components/onboarding/answers";
import { defined } from "@/test/defined";
import { model } from "@/test/marketModel";
import { commitWatchlist, isWatched, setWatchlistOwner } from "@/lib/watchlist";
import Onboarding from "./Onboarding";

let unavailable = false;
let stale = false;
let garageLoaded = true;
const refetchGarage = vi.fn();
const save = vi.fn();
const saveList = vi.fn();
const saveCar = vi.fn();
const models = [
  model("bmw/m3", "BMW", 60_000, 100),
  model("porsche/911", "Porsche", 80_000, 80),
  model("honda/s2000", "Honda", 35_000, 40),
];
const saved = {
  uses: ["selling"],
  interestsMakes: ["Porsche"],
  interestsEras: ["1980s"],
  ownsCollectorCar: "yes",
  ownedCars: ["bmw/m3@1994", "bmw/m3@1995"],
  budget: "75-200k",
  onboardedAt: null,
};

const ownedGarage = [{ modelSlug: "bmw/m3", year: 1994 }];

function pendingSave() {
  let finish: () => void;
  const promise = new Promise<void>((resolve) => { finish = resolve; });
  return { promise, resolve: () => finish() };
}

vi.mock("@/lib/useAuth", () => ({ useAuth: () => ({ session: { user: { id: "owner" } } }) }));
vi.mock("@/lib/preferences", () => ({
  DEFAULT_WATCHLIST_NAME: "Watchlist",
  newId: () => "new-car",
  useWatchlists: () => ({
    source: "supabase",
    isSuccess: true,
    watchlists: [{ name: "Watchlist", id: "default", modelSlugs: ["bmw/m3"], position: 0 }],
  }),
  useSaveWatchlist: () => ({ mutate: saveList }),
  usePreferences: () => ({ preferences: saved, isSuccess: !unavailable && !stale, source: unavailable ? undefined : "supabase", unavailable }),
  useUpdatePreferences: () => ({ mutateAsync: save }),
  useGarage: () => (garageLoaded
    ? { garage: ownedGarage, source: "supabase", refetch: refetchGarage }
    : { garage: [], source: undefined, refetch: refetchGarage }),
  useSaveGarageCar: () => ({ mutateAsync: saveCar }),
}));
vi.mock("@/lib/auctionsQueries", () => ({ useMarketModels: () => ({ data: models }) }));

describe("Onboarding", () => {
  const container = document.createElement("div");
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    save.mockReset();
    saveList.mockReset();
    saveCar.mockReset();
    document.body.append(container);
    root = createRoot(container);
    open();
  });

  function open() {
    act(() => root.render(
      <MemoryRouter initialEntries={["/onboarding"]}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/dashboard" element="Dashboard" />
        </Routes>
      </MemoryRouter>,
    ));
  }

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    commitWatchlist([]);
    unavailable = false;
    stale = false;
    garageLoaded = true;
    vi.unstubAllGlobals();
  });

  function click(label: string) {
    const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === label);
    if (!button) throw new Error(`Missing button: ${label}`);
    act(() => button.click());
  }

  it("asks nothing while the saved answers are unavailable, then picks up where it was", () => {
    click("Buying");
    click("Continue");
    unavailable = true;
    open();
    expect(container.querySelector('[role="status"]')).toHaveTextContent("Your settings are unavailable right now.");
    expect(container.querySelectorAll("button")).toHaveLength(0);
    unavailable = false;
    open();
    expect(container.querySelector("h1")?.textContent).toBe(QUESTION_TITLES.interests);
  });

  it("starts from the saved answers when only a background refresh failed", async () => {
    act(() => root.unmount());
    stale = true;
    root = createRoot(container);
    open();
    await act(async () => { click("Skip for now"); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ uses: ["selling"], interestsMakes: ["Porsche"], budget: "75-200k" }));
  });

  it("does not add cars twice when the garage had failed to load", async () => {
    garageLoaded = false;
    refetchGarage.mockResolvedValueOnce({ data: { value: ownedGarage } });
    open();
    for (let i = 0; i < 4; i++) click("Continue");
    await act(async () => { click("Open my dashboard"); });
    expect(refetchGarage).toHaveBeenCalledWith({ throwOnError: true });
    expect(saveCar.mock.calls.map(([car]) => car.year)).toEqual([1995]);
  });

  it("clears only the skipped question, then saves remaining answers and exits on Skip for now", async () => {
    const preferences = pendingSave();
    save.mockReturnValue(preferences.promise);
    click("Buying");
    click("Continue");
    click("Skip");
    expect(container.querySelector("h1")?.textContent).toBe(QUESTION_TITLES.owns);
    expect(save).not.toHaveBeenCalled();

    await act(async () => { click("Skip for now"); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({
      uses: ["selling", "buying"],
      interestsMakes: [],
      ownedCars: saved.ownedCars,
      budget: saved.budget,
      interestsEras: [],
      onboardedAt: expect.any(String),
    }));
    expect(container.textContent).not.toBe("Dashboard");
    await act(async () => preferences.resolve());
    expect(container.textContent).toBe("Dashboard");
    expect(saveList).not.toHaveBeenCalled();
    expect(saveCar).not.toHaveBeenCalled();
  });

  it("marks onboarding complete when every question is skipped and the user finishes", async () => {
    for (const title of Object.values(QUESTION_TITLES)) {
      expect(container.querySelector("h1")).toHaveTextContent(title);
      expect(container.querySelector("h1")).toHaveFocus();
      click("Skip");
    }
    expect(container.querySelector("h1")).toHaveTextContent("Your dashboard is ready");
    expect(save).not.toHaveBeenCalled();
    await act(async () => { click("Open my dashboard"); });
    expect(save).toHaveBeenCalledWith({
      uses: [], interestsMakes: [], interestsEras: [], ownsCollectorCar: null,
      ownedCars: [], budget: null, onboardedAt: expect.any(String),
    });
    expect(saveCar).not.toHaveBeenCalled();
    expect(container.textContent).toBe("Dashboard");
  });

  it("finishes on Enter, syncing only new selections after preferences and awaiting new cars before exit", async () => {
    const preferences = pendingSave();
    const car = pendingSave();
    save.mockReturnValue(preferences.promise);
    saveCar.mockReturnValue(car.promise);
    for (let i = 0; i < 4; i++) click("Continue");
    act(() => defined(container.querySelector<HTMLButtonElement>("#starter-honda-s2000")).click());
    const enterReady = () => {
      defined(container.querySelector("h1")).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    };
    await act(async () => enterReady());
    await act(async () => enterReady());
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ ...saved, onboardedAt: expect.any(String) });
    expect(saveList).not.toHaveBeenCalled();
    expect(saveCar).not.toHaveBeenCalled();
    await act(async () => preferences.resolve());
    expect(saveList).toHaveBeenCalledTimes(1);
    expect(saveList).toHaveBeenCalledWith({
      id: "default", name: "Watchlist", position: 0, modelSlugs: ["bmw/m3", "porsche/911"],
    });
    expect(saveCar).toHaveBeenCalledTimes(1);
    expect(saveCar).toHaveBeenCalledWith(expect.objectContaining({ modelSlug: "bmw/m3", year: 1995 }));
    expect(container.textContent).not.toBe("Dashboard");
    await act(async () => car.resolve());
    expect(container.textContent).toBe("Dashboard");
  });

  it("stars the chosen cars for the account that chose them when the account changes during the save", async () => {
    const preferences = pendingSave();
    save.mockReturnValue(preferences.promise);
    for (let i = 0; i < 4; i++) click("Continue");
    await act(async () => { click("Open my dashboard"); });
    act(() => setWatchlistOwner("next"));
    await act(async () => preferences.resolve());
    expect(isWatched("porsche/911", "next")).toBe(false);
    expect(isWatched("porsche/911", "owner")).toBe(true);
  });

  it("lets Enter advance an answered question except on buttons, inputs and links", () => {
    const heading = container.querySelector("h1");
    const main = container.querySelector("main");
    if (!heading || !main) throw new Error("Missing onboarding question");
    function enter(target: Element) {
      act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); });
    }

    click("Selling");
    enter(heading);
    expect(heading.textContent).toBe(QUESTION_TITLES.uses);
    click("Buying");
    for (const tag of ["button", "input", "a"]) {
      const control = document.createElement(tag);
      main.append(control);
      enter(control);
      control.remove();
      expect(heading.textContent).toBe(QUESTION_TITLES.uses);
    }
    enter(heading);
    expect(heading.textContent).toBe(QUESTION_TITLES.interests);
  });
});
